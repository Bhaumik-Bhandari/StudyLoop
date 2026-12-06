import { Router } from "express";
import { createSectionSchema, joinSectionSchema, sectionTimetableSchema } from "../../../packages/shared/src/index.js";
import { requireSession } from "./accounts.js";
import { Section } from "./models.js";
import { createJoinCode, toSectionPayload } from "./sectionRules.js";

const router = Router();
const joinAttempts = new Map();

router.use((_request, response, next) => {
  if (!_request.app.locals.studentFeaturesEnabled) return response.status(503).json({ error: { code: "STUDENT_FEATURES_DISABLED", message: "Section sharing is disabled until this server is explicitly configured for student accounts." } });
  if (!_request.app.locals.databaseReady) return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Section sharing needs the local database. Start MongoDB and try again." } });
  return next();
});
router.use(requireSession);

router.get("/mine", async (request, response, next) => {
  try {
    const section = await Section.findOne({ memberIds: request.accountUser._id }).lean();
    return response.json({ section: section ? toSectionPayload(section) : null });
  } catch (error) { return next(error); }
});

router.post("/", async (request, response, next) => {
  try {
    const parsed = createSectionSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_SECTION", message: "Enter the college, branch, semester, and section name." } });
    if (await Section.exists({ memberIds: request.accountUser._id })) return response.status(409).json({ error: { code: "ALREADY_IN_SECTION", message: "Leave your current section before creating another." } });
    const section = await Section.create({ ...parsed.data, joinCode: createJoinCode(), memberIds: [request.accountUser._id], createdBy: request.accountUser._id });
    return response.status(201).json({ section: toSectionPayload(section) });
  } catch (error) { return next(error); }
});

router.post("/join", async (request, response, next) => {
  try {
    const now = Date.now();
    const key = request.ip ?? "unknown";
    let attempt = joinAttempts.get(key);
    if (!attempt || now - attempt.startedAt >= 15 * 60_000) { attempt = { startedAt: now, count: 0 }; joinAttempts.set(key, attempt); }
    attempt.count += 1;
    if (attempt.count > 30) return response.status(429).json({ error: { code: "TOO_MANY_ATTEMPTS", message: "Too many section-code attempts. Wait 15 minutes and try again." } });
    if (joinAttempts.size > 1_000) for (const [ip, entry] of joinAttempts) if (now - entry.startedAt >= 15 * 60_000) joinAttempts.delete(ip);
    const parsed = joinSectionSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_JOIN_CODE", message: "Enter a valid 10-character section code." } });
    if (await Section.exists({ memberIds: request.accountUser._id })) return response.status(409).json({ error: { code: "ALREADY_IN_SECTION", message: "You are already in a section." } });
    const section = await Section.findOneAndUpdate(
      { joinCode: parsed.data.joinCode },
      { $addToSet: { memberIds: request.accountUser._id } },
      { new: true, runValidators: true },
    );
    if (!section) return response.status(404).json({ error: { code: "SECTION_NOT_FOUND", message: "That section code was not found." } });
    return response.json({ section: toSectionPayload(section) });
  } catch (error) { return next(error); }
});

router.get("/:sectionId/timetable", async (request, response, next) => {
  try {
    const section = await Section.findOne({ _id: request.params.sectionId, memberIds: request.accountUser._id }).lean();
    if (!section) return response.status(404).json({ error: { code: "SECTION_NOT_FOUND", message: "Section not found." } });
    return response.json({ section: toSectionPayload(section), slots: section.timetable.map(({ subjectName, dayOfWeek, startTime, endTime, type, room }) => ({ subjectName, dayOfWeek, startTime, endTime, type, room })) });
  } catch (error) { return next(error); }
});

router.put("/:sectionId/timetable", async (request, response, next) => {
  try {
    const parsed = sectionTimetableSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_TIMETABLE", message: "Review the timetable: class days and times must be valid." } });
    const section = await Section.findOne({ _id: request.params.sectionId, createdBy: request.accountUser._id });
    if (!section) return response.status(404).json({ error: { code: "SECTION_NOT_FOUND", message: "Only the section creator can update its shared timetable." } });
    section.timetable = parsed.data.slots.map((slot, index) => ({ ...slot, version: (section.timetable[index]?.version ?? 0) + 1 }));
    await section.save();
    return response.json({ saved: true, slots: section.timetable.length });
  } catch (error) { return next(error); }
});

export default router;
