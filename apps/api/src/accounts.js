import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Router } from "express";
import { z } from "zod";
import { createAccountSchema, loginSchema, studyDataSchema } from "../../../packages/shared/src/index.js";
import { AuthSession, FocusSession, Section, StudyData, StreakGroup, User } from "./models.js";
import { buildAccountExport } from "./accountExport.js";
import { saveStudyBackupIfCurrent } from "./studyBackup.js";
import { removeUserFromSections } from "./sectionLifecycle.js";
import { createMongoRateLimiter } from "./mongoRateLimiter.js";

const router = Router();
const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "studyloop_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CONSENT_VERSION = "local-server-storage-1";
const authLimiter = createMongoRateLimiter({ windows: [{ durationMs: 15 * 60_000, maxRequests: 10 }], keyPrefix: "account-auth" });
const emailInputSchema = createAccountSchema.pick({ email: true });
const verificationInputSchema = z.object({ token: z.string().trim().min(32).max(100) }).strict();
const passwordResetSchema = z.object({ token: z.string().trim().min(32).max(100), password: z.string().min(12).max(128) }).strict();
const studyBackupWriteSchema = z.object({
  data: studyDataSchema,
  expectedUpdatedAt: z.union([z.string().datetime(), z.null()]),
  enableSync: z.boolean().default(false),
}).strict();
const syncPreferenceSchema = z.object({ enabled: z.boolean() }).strict();

router.get("/status", (request, response) => response.json({
  enabled: Boolean(request.app.locals.studentFeaturesEnabled),
  mode: request.app.locals.nodeEnv,
  databaseReady: Boolean(request.app.locals.databaseReady),
}));

router.use((_request, response, next) => {
  if (!_request.app.locals.studentFeaturesEnabled) {
    return response.status(503).json({ error: { code: "STUDENT_FEATURES_DISABLED", message: "StudyLoop accounts are disabled until this server is explicitly configured for student accounts." } });
  }
  return next();
});

function databaseReady(request, response, next) {
  if (request.app.locals.databaseReady) return next();
  return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Account storage is unavailable. Check the database connection for this StudyLoop service." } });
}

function sameOrigin(request, response, next) {
  if (!request.app.locals.isAllowedWebOrigin(request.get("Origin"))) {
    return response.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." } });
  }
  return next();
}

async function authRateLimit(request, response, next) {
  try {
    if (!await authLimiter.allow(request.ip ?? "unknown")) return response.status(429).json({ error: { code: "TOO_MANY_ATTEMPTS", message: "Too many account attempts. Wait 15 minutes and try again." } });
    return next();
  } catch (error) {
    return next(error);
  }
}

function readCookie(request, name) {
  const entry = (request.headers.cookie ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : "";
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api",
    maxAge: SESSION_TTL_MS,
  };
}

function clearSessionCookie(response) {
  const { maxAge: _maxAge, ...options } = cookieOptions();
  response.clearCookie(SESSION_COOKIE, options);
}

async function issueSession(user, response) {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await AuthSession.create({ userId: user._id, tokenHash, expiresAt });
  response.cookie(SESSION_COOKIE, rawToken, cookieOptions());
}

export async function requireSession(request, response, next) {
  try {
    const rawToken = readCookie(request, SESSION_COOKIE);
    if (!rawToken || rawToken.length > 100) return response.status(401).json({ error: { code: "AUTH_REQUIRED", message: "Sign in to continue." } });
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const session = await AuthSession.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
    if (!session) {
      clearSessionCookie(response);
      return response.status(401).json({ error: { code: "AUTH_REQUIRED", message: "Sign in to continue." } });
    }
    const user = await User.findById(session.userId).select("email displayName emailVerifiedAt storageConsentAt storageConsentVersion geminiInteractionId createdAt");
    if (!user) {
      await AuthSession.deleteOne({ _id: session._id });
      clearSessionCookie(response);
      return response.status(401).json({ error: { code: "AUTH_REQUIRED", message: "Sign in to continue." } });
    }
    request.accountUser = user;
    request.accountSession = session;
    if (!user.emailVerifiedAt) {
      clearSessionCookie(response);
      await AuthSession.deleteOne({ _id: session._id });
      return response.status(403).json({ error: { code: "EMAIL_NOT_VERIFIED", message: "Verify your email address to use this account." } });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

function userPayload(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName ?? "",
    emailVerified: Boolean(user.emailVerifiedAt),
    storageConsentAt: user.storageConsentAt.toISOString(),
    storageConsentVersion: user.storageConsentVersion,
  };
}

async function passwordHash(password, salt) {
  return scrypt(password, salt, 64, { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

async function sendAccountActionEmail({ email, rawToken, action, subject, description }) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    throw Object.assign(new Error("Account email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL in the API environment."), { status: 503 });
  }
  const link = new URL("/account", process.env.WEB_ORIGIN ?? "http://127.0.0.1:5173");
  link.searchParams.set(action, rawToken);
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL,
      to: [email],
      subject,
      text: `${description}\n\nOpen this link: ${link.toString()}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
    }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!sent?.ok) throw Object.assign(new Error("We could not send the account email. Check the email service settings and try again."), { status: 502 });
}

const sendVerificationEmail = (email, rawToken) => sendAccountActionEmail({
  email,
  rawToken,
  action: "verifyEmail",
  subject: "Verify your StudyLoop email",
  description: "Confirm that you own this email address to activate your StudyLoop account.",
});

router.post("/password/reset/request", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = emailInputSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter a valid email address." } });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("email emailVerifiedAt");
    if (user?.emailVerifiedAt) {
      const rawToken = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      await User.updateOne({ _id: user._id }, { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: new Date(Date.now() + 30 * 60_000) } });
      try {
        await sendAccountActionEmail({
          email: user.email,
          rawToken,
          action: "resetPassword",
          subject: "Reset your StudyLoop password",
          description: "A password reset was requested for your StudyLoop account.",
        });
      } catch {
        await User.updateOne({ _id: user._id, passwordResetTokenHash: tokenHash }, { $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 } });
      }
    }
    return response.status(202).json({ sent: true, message: "If a verified account exists, StudyLoop will email a reset link when email delivery is configured." });
  } catch (error) {
    return next(error);
  }
});

router.post("/password/reset/confirm", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = passwordResetSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_RESET", message: "This password reset link is invalid or expired, or the new password does not meet the requirements." } });
    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const user = await User.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: new Date() }, emailVerifiedAt: { $ne: null } })
      .select("+passwordResetTokenHash +passwordResetExpiresAt");
    if (!user) return response.status(400).json({ error: { code: "INVALID_RESET", message: "This password reset link is invalid, expired, or already used. Request another link." } });
    const salt = randomBytes(16).toString("hex");
    const derived = await passwordHash(parsed.data.password, salt);
    user.passwordSalt = salt;
    user.passwordHash = derived.toString("base64url");
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    await AuthSession.deleteMany({ userId: user._id });
    clearSessionCookie(response);
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.post("/register", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = createAccountSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter a valid email, a password of at least 12 characters, and accept storage for this StudyLoop account." } });
    const email = parsed.data.email.toLowerCase();
    const existingUser = await User.exists({ email });
    if (existingUser) return response.status(409).json({ error: { code: "ACCOUNT_EXISTS", message: "An account with that email already exists. Sign in instead." } });
    const salt = randomBytes(16).toString("hex");
    const derived = await passwordHash(parsed.data.password, salt);
    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await User.create({
      email,
      passwordSalt: salt,
      passwordHash: derived.toString("base64url"),
      storageConsentAt: new Date(),
      storageConsentVersion: CONSENT_VERSION,
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + 30 * 60_000),
    });
    let emailSent = true;
    try { await sendVerificationEmail(email, rawToken); } catch { emailSent = false; }
    return response.status(201).json({ verificationRequired: true, email, emailSent });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter a valid email and password." } });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordSalt +passwordHash email displayName emailVerifiedAt storageConsentAt storageConsentVersion");
    if (!user) return response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
    const candidate = await passwordHash(parsed.data.password, user.passwordSalt);
    const expected = Buffer.from(user.passwordHash, "base64url");
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) {
      return response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
    }
    if (!user.emailVerifiedAt) return response.status(403).json({ error: { code: "EMAIL_NOT_VERIFIED", message: "Verify your email address before signing in. You can request a new verification email." } });
    await issueSession(user, response);
    return response.json({ user: userPayload(user) });
  } catch (error) {
    return next(error);
  }
});

router.post("/verify-email", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = verificationInputSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_VERIFICATION", message: "This verification link is invalid or expired. Request a new one." } });
    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const user = await User.findOneAndUpdate(
      { emailVerificationTokenHash: tokenHash, emailVerificationExpiresAt: { $gt: new Date() }, emailVerifiedAt: null },
      { $set: { emailVerifiedAt: new Date() }, $unset: { emailVerificationTokenHash: 1, emailVerificationExpiresAt: 1 } },
      { new: true },
    );
    if (!user) return response.status(400).json({ error: { code: "INVALID_VERIFICATION", message: "This verification link is invalid, expired, or already used. Request a new one." } });
    return response.json({ verified: true });
  } catch (error) {
    return next(error);
  }
});

router.post("/verification/resend", databaseReady, sameOrigin, authRateLimit, async (request, response, next) => {
  try {
    const parsed = emailInputSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter a valid email address." } });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("email emailVerifiedAt");
    if (user && !user.emailVerifiedAt) {
      const rawToken = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      user.emailVerificationTokenHash = tokenHash;
      user.emailVerificationExpiresAt = new Date(Date.now() + 30 * 60_000);
      await user.save();
      await sendVerificationEmail(user.email, rawToken);
    }
    return response.status(202).json({ sent: true, message: "If an unverified account exists for that address, a verification email has been sent." });
  } catch (error) {
    return next(error);
  }
});

router.post("/logout", sameOrigin, async (request, response, next) => {
  try {
    const rawToken = readCookie(request, SESSION_COOKIE);
    if (rawToken && rawToken.length <= 100 && request.app.locals.databaseReady) {
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      try {
        await AuthSession.deleteOne({ tokenHash });
      } catch {
        // Clear the browser cookie even when the local database is stopping.
      }
    }
    clearSessionCookie(response);
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.get("/me", databaseReady, requireSession, (request, response) => response.json({ user: userPayload(request.accountUser) }));

router.get("/me/sessions", databaseReady, requireSession, async (request, response, next) => {
  try {
    const now = new Date();
    const [current, otherSessionCount] = await Promise.all([
      AuthSession.findOne({ _id: request.accountSession._id, userId: request.accountUser._id, expiresAt: { $gt: now } })
        .select("createdAt expiresAt")
        .lean(),
      AuthSession.countDocuments({ userId: request.accountUser._id, _id: { $ne: request.accountSession._id }, expiresAt: { $gt: now } }),
    ]);
    if (!current) return response.status(401).json({ error: { code: "AUTH_REQUIRED", message: "Sign in to continue." } });
    return response.json({
      currentSession: { createdAt: current.createdAt.toISOString(), expiresAt: current.expiresAt.toISOString() },
      otherSessionCount,
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/me/sessions/revoke-others", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    const result = await AuthSession.deleteMany({ userId: request.accountUser._id, _id: { $ne: request.accountSession._id } });
    return response.json({ revokedCount: result.deletedCount ?? 0 });
  } catch (error) {
    return next(error);
  }
});

router.patch("/me/profile", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    const parsed = z.object({ displayName: z.string().trim().min(1).max(40) }).strict().safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_PROFILE", message: "Choose a display name between 1 and 40 characters." } });
    const user = await User.findByIdAndUpdate(request.accountUser._id, { $set: { displayName: parsed.data.displayName } }, { new: true, runValidators: true }).select("email displayName emailVerifiedAt storageConsentAt storageConsentVersion");
    return response.json({ user: userPayload(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me/export", databaseReady, requireSession, async (request, response, next) => {
  try {
    const userId = request.accountUser._id;
    const [backup, sections, groups, focusSessions] = await Promise.all([
      StudyData.findOne({ userId }).select("schemaVersion data syncEnabled updatedAt").lean(),
      Section.find({ $or: [{ memberIds: userId }, { createdBy: userId }] })
        .select("college branch semester name joinCode memberIds createdBy createdAt updatedAt")
        .lean(),
      StreakGroup.find({ memberIds: userId }).select("name joinCode ownerId memberIds dailyGoalMinutes streakMode timezone createdAt updatedAt").lean(),
      FocusSession.find({ userId }).select("clientSessionId startedAt endedAt plannedMinutes mode status focusMinutes createdAt updatedAt").sort({ startedAt: -1 }).lean(),
    ]);
    const payload = buildAccountExport({ user: request.accountUser, backup, sections, groups, focusSessions });
    response.setHeader("Content-Disposition", `attachment; filename="studyloop-account-${new Date().toISOString().slice(0, 10)}.json"`);
    return response.json(payload);
  } catch (error) {
    return next(error);
  }
});

router.get("/data", databaseReady, requireSession, async (request, response, next) => {
  try {
    const backup = await StudyData.findOne({ userId: request.accountUser._id }).select("schemaVersion data syncEnabled updatedAt").lean();
    return response.json({ backup: backup ? { schemaVersion: backup.schemaVersion, data: backup.data, syncEnabled: Boolean(backup.syncEnabled), updatedAt: backup.updatedAt.toISOString() } : null });
  } catch (error) {
    return next(error);
  }
});

router.patch("/data/sync", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    const parsed = syncPreferenceSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_SYNC_SETTING", message: "Choose whether automatic account sync is enabled." } });
    const existing = await StudyData.exists({ userId: request.accountUser._id });
    if (!existing && parsed.data.enabled) return response.status(409).json({ error: { code: "SYNC_INITIAL_BACKUP_REQUIRED", message: "Save this browser's study data once before enabling automatic sync." } });
    const result = await StudyData.findOneAndUpdate(
      { userId: request.accountUser._id },
      { $set: { syncEnabled: parsed.data.enabled } },
      { new: true, timestamps: false },
    ).select("syncEnabled updatedAt").lean();
    return response.json({ enabled: Boolean(result?.syncEnabled), updatedAt: result?.updatedAt?.toISOString?.() ?? null });
  } catch (error) {
    return next(error);
  }
});

router.put("/data", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    const parsed = studyBackupWriteSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_STUDY_DATA", message: "The study data is invalid or exceeds the supported limits." } });
    const result = await saveStudyBackupIfCurrent({
      userId: request.accountUser._id,
      data: parsed.data.data,
      expectedUpdatedAt: parsed.data.expectedUpdatedAt,
      enableSync: parsed.data.enableSync,
    });
    if (!result.saved) return response.status(409).json({
      error: { code: "STUDY_DATA_CHANGED", message: "A newer account backup exists. Refresh the backup before replacing it." },
      backup: result.current ? { ...result.current, updatedAt: result.current.updatedAt.toISOString() } : null,
    });
    return response.json({ saved: true, schemaVersion: result.backup.schemaVersion, updatedAt: result.backup.updatedAt.toISOString() });
  } catch (error) {
    return next(error);
  }
});

router.put("/data/auto-sync", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    const parsed = studyBackupWriteSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_STUDY_DATA", message: "The study data is invalid or exceeds the supported limits." } });
    const result = await saveStudyBackupIfCurrent({
      userId: request.accountUser._id,
      data: parsed.data.data,
      expectedUpdatedAt: parsed.data.expectedUpdatedAt,
      requireSyncEnabled: true,
    });
    if (result.reason === "sync-disabled") return response.status(409).json({ error: { code: "SYNC_DISABLED", message: "Automatic sync is turned off for this account." } });
    if (!result.saved) return response.status(409).json({
      error: { code: "STUDY_DATA_CHANGED", message: "Study data changed on another device. Choose which copy to keep before syncing again." },
      backup: result.current ? { ...result.current, updatedAt: result.current.updatedAt.toISOString() } : null,
    });
    return response.json({ saved: true, schemaVersion: result.backup.schemaVersion, updatedAt: result.backup.updatedAt.toISOString() });
  } catch (error) {
    return next(error);
  }
});

router.delete("/me", databaseReady, sameOrigin, requireSession, async (request, response, next) => {
  try {
    await removeUserFromSections(request.accountUser._id);
    await StudyData.deleteOne({ userId: request.accountUser._id });
    await AuthSession.deleteMany({ userId: request.accountUser._id });
    await FocusSession.deleteMany({ userId: request.accountUser._id });
    const groups = await StreakGroup.find({ memberIds: request.accountUser._id });
    for (const group of groups) {
      group.memberIds = group.memberIds.filter((id) => !id.equals(request.accountUser._id));
      if (!group.memberIds.length) await StreakGroup.deleteOne({ _id: group._id });
      else {
        if (group.ownerId.equals(request.accountUser._id)) group.ownerId = group.memberIds[0];
        await group.save();
      }
    }
    await User.deleteOne({ _id: request.accountUser._id });
    clearSessionCookie(response);
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
