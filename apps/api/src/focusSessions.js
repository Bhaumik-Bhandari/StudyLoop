import { Router } from "express";
import { z } from "zod";
import { requireSession } from "./accounts.js";
import { FocusSession } from "./models.js";
import { createMongoRateLimiter } from "./mongoRateLimiter.js";

const router = Router();
const limiter = createMongoRateLimiter({ windows: [{ durationMs: 60_000, maxRequests: 40 }], keyPrefix: "focus-session" });
const startSchema = z.object({
  clientSessionId: z.string().trim().min(1).max(120),
  plannedMinutes: z.number().int().min(5).max(240),
  mode: z.enum(["screen", "paper"]),
  active: z.boolean().default(true),
}).strict();

router.use(async (request, response, next) => {
  if (!request.app.locals.studentFeaturesEnabled) return response.status(503).json({ error: { code: "STUDENT_FEATURES_DISABLED", message: "Account-timed sessions are disabled until this server is explicitly configured for student accounts." } });
  if (!request.app.locals.databaseReady) return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Account-timed sessions need the account database." } });
  if (!await limiter.allow(request.ip ?? "unknown")) return response.status(429).json({ error: { code: "TOO_MANY_REQUESTS", message: "Too many focus session updates. Wait a moment and try again." } });
  return next();
});
router.use(requireSession);

function payload(session) {
  return {
    sessionId: session._id.toString(),
    clientSessionId: session.clientSessionId,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    focusMinutes: session.focusMinutes,
  };
}

router.post("/start", async (request, response, next) => {
  try {
    const parsed = startSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_SESSION", message: "The focus session details are invalid." } });
    const { clientSessionId, plannedMinutes, mode, active } = parsed.data;
    const existing = await FocusSession.findOne({ userId: request.accountUser._id, clientSessionId });
    if (existing) return response.json({ session: payload(existing), verified: true });
    const currentActive = await FocusSession.findOne({ userId: request.accountUser._id, isActive: true });
    if (currentActive) {
      const staleCutoff = new Date(Date.now() - 12 * 60 * 60_000);
      if (currentActive.startedAt < staleCutoff) {
        if (currentActive.status === "running" && currentActive.activeSince) currentActive.accumulatedFocusMs += Math.max(0, Date.now() - currentActive.activeSince.getTime());
        currentActive.activeSince = null;
        currentActive.status = "completed";
        currentActive.isActive = false;
        currentActive.endedAt = new Date();
        currentActive.focusMinutes = Math.min(720, Math.floor(currentActive.accumulatedFocusMs / 60_000));
        await currentActive.save();
      } else {
        return response.status(409).json({ error: { code: "SESSION_ALREADY_ACTIVE", message: "Finish or pause your other account session before starting this one." } });
      }
    }
    const now = new Date();
    const session = await FocusSession.create({
      userId: request.accountUser._id,
      clientSessionId,
      plannedMinutes,
      mode,
      startedAt: now,
      activeSince: active ? now : null,
      status: active ? "running" : "paused",
      isActive: true,
    });
    return response.status(201).json({ session: payload(session), verified: true });
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ error: { code: "SESSION_ALREADY_ACTIVE", message: "Another session was started at the same time. Refresh and continue the active one." } });
    return next(error);
  }
});

async function changeSession(request, response, next, operation) {
  try {
    const clientSessionId = request.params.clientSessionId;
    if (!clientSessionId || clientSessionId.length > 120) return response.status(400).json({ error: { code: "INVALID_SESSION", message: "The session identifier is invalid." } });
    const session = await FocusSession.findOne({ userId: request.accountUser._id, clientSessionId, isActive: true });
    if (!session) return response.status(404).json({ error: { code: "SESSION_NOT_FOUND", message: "No active account session was found." } });
    const now = new Date();
    if (operation === "pause" && session.status === "running") {
      session.accumulatedFocusMs += Math.max(0, now - session.activeSince);
      session.activeSince = null;
      session.status = "paused";
    } else if (operation === "resume" && session.status === "paused") {
      session.activeSince = now;
      session.status = "running";
    } else if (operation === "end") {
      if (session.status === "running" && session.activeSince) session.accumulatedFocusMs += Math.max(0, now - session.activeSince);
      session.activeSince = null;
      session.status = "completed";
      session.isActive = false;
      session.endedAt = now;
      session.focusMinutes = Math.min(720, Math.floor(session.accumulatedFocusMs / 60_000));
    }
    await session.save();
    return response.json({ session: payload(session), verified: true });
  } catch (error) {
    return next(error);
  }
}

router.post("/:clientSessionId/pause", (request, response, next) => changeSession(request, response, next, "pause"));
router.post("/:clientSessionId/resume", (request, response, next) => changeSession(request, response, next, "resume"));
router.post("/:clientSessionId/end", (request, response, next) => changeSession(request, response, next, "end"));

export default router;
