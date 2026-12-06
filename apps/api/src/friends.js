import { randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireSession } from "./accounts.js";
import { FocusSession, StreakGroup, User } from "./models.js";
import { createMongoRateLimiter } from "./mongoRateLimiter.js";
import { dateKeyForZone, streakFrom } from "./friendStreaks.js";

const router = Router();
const attempts = createMongoRateLimiter({ windows: [{ durationMs: 15 * 60_000, maxRequests: 20 }], keyPrefix: "friend-invite" });
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeSchema = z.object({ joinCode: z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{10}$/) }).strict();
const createSchema = z.object({
  name: z.string().trim().min(1).max(40),
  dailyGoalMinutes: z.number().int().min(20).max(120).default(20),
  streakMode: z.enum(["everyone", "four-fifths"]).default("everyone"),
  timezone: z.string().trim().min(1).max(80),
}).strict();

router.use((_request, response, next) => {
  if (!_request.app.locals.studentFeaturesEnabled) return response.status(503).json({ error: { code: "STUDENT_FEATURES_DISABLED", message: "Friend streaks are disabled until this server is explicitly configured for student accounts." } });
  if (!_request.app.locals.databaseReady) return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Friend streaks need the account database. Start MongoDB and try again." } });
  return next();
});
router.use(requireSession);

function createJoinCode() {
  return Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

async function groupPayload(group, now = new Date(), requesterId = "") {
  const memberIds = group.memberIds.map((id) => id.toString());
  const [users, sessions] = await Promise.all([
    User.find({ _id: { $in: group.memberIds } }).select("displayName").lean(),
    FocusSession.find({ userId: { $in: group.memberIds }, status: "completed", endedAt: { $gte: new Date(now.getTime() - 100 * 86_400_000) } }).select("userId endedAt focusMinutes").lean(),
  ]);
  const names = new Map(users.map((user) => [user._id.toString(), user.displayName || "Study buddy"]));
  const minutesByMember = new Map(memberIds.map((id) => [id, new Map()]));
  for (const session of sessions) {
    const userId = session.userId.toString();
    const day = dateKeyForZone(session.endedAt, group.timezone);
    const daily = minutesByMember.get(userId);
    if (daily) daily.set(day, Math.min(240, (daily.get(day) ?? 0) + Number(session.focusMinutes ?? 0)));
  }
  const today = dateKeyForZone(now, group.timezone);
  const members = memberIds.map((id) => {
    const daily = minutesByMember.get(id);
    const goalDays = new Set([...daily.entries()].filter(([, minutes]) => minutes >= group.dailyGoalMinutes).map(([day]) => day));
    return {
      isRequester: id === String(requesterId),
    displayName: names.get(id),
      todayMinutes: daily.get(today) ?? 0,
      goalMinutes: group.dailyGoalMinutes,
      todayGoalMet: (daily.get(today) ?? 0) >= group.dailyGoalMinutes,
      personalStreak: streakFrom(goalDays, today),
      focusingNow: false,
      dailyMinutes: daily,
    };
  });
  const activeSessions = await FocusSession.find({
    userId: { $in: group.memberIds },
    isActive: true,
    status: "running",
    startedAt: { $gte: new Date(now.getTime() - 12 * 60 * 60_000) },
  }).select("userId").lean();
  const activeMembers = new Set(activeSessions.map((session) => session.userId.toString()));
  members.forEach((member, index) => { member.focusingNow = activeMembers.has(memberIds[index]); });

  const qualifyingDays = new Set();
  const knownDays = new Set(members.flatMap((member) => [...member.dailyMinutes.keys()]));
  for (const day of knownDays) {
    const count = members.filter((member) => (member.dailyMinutes.get(day) ?? 0) >= group.dailyGoalMinutes).length;
    const needed = group.streakMode === "four-fifths" ? Math.ceil(members.length * 0.8) : members.length;
    if (count >= needed) qualifyingDays.add(day);
  }
  return {
    id: group._id.toString(),
    name: group.name,
    joinCode: group.joinCode,
    isOwner: group.ownerId.toString() === String(requesterId),
    dailyGoalMinutes: group.dailyGoalMinutes,
    streakMode: group.streakMode,
    timezone: group.timezone,
    memberCount: members.length,
    currentStreak: streakFrom(qualifyingDays, today),
    members: members.map(({ dailyMinutes: _dailyMinutes, ...member }) => member),
  };
}

router.get("/groups", async (request, response, next) => {
  try {
    const groups = await StreakGroup.find({ memberIds: request.accountUser._id }).sort({ updatedAt: -1 }).lean();
    return response.json({ groups: await Promise.all(groups.map((group) => groupPayload(group, new Date(), request.accountUser._id))) });
  } catch (error) { return next(error); }
});

router.post("/groups", async (request, response, next) => {
  try {
    if (!request.accountUser.displayName?.trim()) return response.status(400).json({ error: { code: "PROFILE_NAME_REQUIRED", message: "Set a display name in Account details before creating or joining a friend group." } });
    const parsed = createSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_GROUP", message: "Add a name, a daily focus goal, and a valid timezone." } });
    try { new Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone }); }
    catch { return response.status(400).json({ error: { code: "INVALID_TIMEZONE", message: "Choose a valid timezone from your device." } }); }
    const group = await StreakGroup.create({ ...parsed.data, joinCode: createJoinCode(), ownerId: request.accountUser._id, memberIds: [request.accountUser._id] });
    return response.status(201).json({ group: await groupPayload(group, new Date(), request.accountUser._id) });
  } catch (error) { return next(error); }
});

router.post("/join", async (request, response, next) => {
  try {
    if (!request.accountUser.displayName?.trim()) return response.status(400).json({ error: { code: "PROFILE_NAME_REQUIRED", message: "Set a display name in Account details before creating or joining a friend group." } });
    if (!await attempts.allow(request.ip ?? "unknown")) return response.status(429).json({ error: { code: "TOO_MANY_ATTEMPTS", message: "Too many invite-code attempts. Wait 15 minutes and try again." } });
    const parsed = codeSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_INVITE", message: "Enter a valid 10-character invite code." } });
    const group = await StreakGroup.findOne({ joinCode: parsed.data.joinCode });
    if (!group) return response.status(404).json({ error: { code: "INVITE_NOT_FOUND", message: "That friend group invite was not found." } });
    if (group.memberIds.some((id) => id.equals(request.accountUser._id))) return response.status(409).json({ error: { code: "ALREADY_IN_GROUP", message: "You already joined this group." } });
    if (group.memberIds.length >= 5) return response.status(409).json({ error: { code: "GROUP_FULL", message: "This group has reached its five-member limit." } });
    group.memberIds.push(request.accountUser._id);
    await group.save();
    return response.status(200).json({ group: await groupPayload(group, new Date(), request.accountUser._id) });
  } catch (error) { return next(error); }
});

router.post("/groups/:groupId/leave", async (request, response, next) => {
  try {
    const group = await StreakGroup.findOne({ _id: request.params.groupId, memberIds: request.accountUser._id });
    if (!group) return response.status(404).json({ error: { code: "GROUP_NOT_FOUND", message: "This group is no longer available." } });
    group.memberIds = group.memberIds.filter((id) => !id.equals(request.accountUser._id));
    if (group.memberIds.length === 0) await StreakGroup.deleteOne({ _id: group._id });
    else {
      if (group.ownerId.equals(request.accountUser._id)) group.ownerId = group.memberIds[0];
      await group.save();
    }
    return response.json({ left: true });
  } catch (error) { return next(error); }
});

export default router;
