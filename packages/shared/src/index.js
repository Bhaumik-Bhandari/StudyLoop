import { z } from "zod";

export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal("studyloop-api"),
  database: z.enum(["connected", "connecting", "disconnected"]),
  timestamp: z.string().datetime(),
});

export const sessionModeSchema = z.enum(["screen", "paper"]);

export const sessionStartSchema = z.object({
  subjectId: z.string().min(1),
  mode: sessionModeSchema,
  plannedMinutes: z.number().int().min(5).max(240),
}).strict();

export const sessionEndSchema = z.object({
  actualMinutes: z.number().int().min(1).max(720),
  focusRating: z.number().int().min(1).max(5),
}).strict();

export const createAccountSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  consentToServerStorage: z.literal(true),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

const sectionClassSchema = z.object({
  subjectName: z.string().trim().min(1).max(120),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  type: z.enum(["lecture", "lab", "tutorial"]).default("lecture"),
  room: z.string().trim().max(120).default(""),
}).strict().refine((slot) => slot.endTime > slot.startTime, { message: "Class end must be after its start." });

export const createSectionSchema = z.object({
  college: z.string().trim().min(1).max(100),
  branch: z.string().trim().min(1).max(80),
  semester: z.string().trim().min(1).max(12),
  name: z.string().trim().min(1).max(40),
}).strict();

export const joinSectionSchema = z.object({ joinCode: z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{10}$/) }).strict();
export const sectionTimetableSchema = z.object({ slots: z.array(sectionClassSchema).max(300) }).strict();

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(""));
const boundedIdSchema = z.string().min(1).max(120);

const storedSubjectSchema = z.object({
  id: boundedIdSchema,
  name: z.string().trim().min(1).max(60),
  examDate: localDateSchema.optional(),
  color: z.enum(["coral", "yellow", "mint"]).optional(),
}).strict();

const storedTaskSchema = z.object({
  id: boundedIdSchema,
  date: localDateSchema.optional(),
  time: z.string().max(10).optional(),
  subjectId: boundedIdSchema.optional(),
  subject: z.string().max(60).optional(),
  title: z.string().trim().min(1).max(180),
  kind: z.string().max(40).optional(),
  minutes: z.number().int().min(1).max(720).optional(),
  done: z.boolean(),
  next: z.boolean().optional(),
}).strict();

const storedSessionSchema = z.object({
  id: boundedIdSchema,
  subjectId: boundedIdSchema,
  subjectName: z.string().max(60),
  mode: sessionModeSchema,
  plannedMinutes: z.number().int().min(1).max(720),
  actualMinutes: z.number().int().min(1).max(720).optional(),
  focusRating: z.number().int().min(1).max(5).optional(),
  startedAt: z.number().finite().positive(),
  endedAt: z.number().finite().positive().optional(),
  pausedAt: z.number().finite().positive().nullable().optional(),
  pausedTotalMs: z.number().finite().nonnegative().optional(),
  manual: z.boolean().optional(),
}).strict();

const storedSessionV4Schema = storedSessionSchema.extend({
  timerMode: z.enum(["standard", "pomodoro"]).optional(),
  pomodoroWorkMinutes: z.union([z.literal(25), z.literal(50)]).optional(),
  pomodoroBreakMinutes: z.number().int().min(5).max(15).optional(),
  pomodoroMaxBreaks: z.number().int().min(0).max(4).optional(),
  pomodoroBreaksTaken: z.number().int().min(0).max(4).optional(),
  sessionTasks: z.array(z.object({ id: boundedIdSchema, title: z.string().trim().min(1).max(120), done: z.boolean() }).strict()).max(100).optional(),
  pomodoroPhase: z.enum(["focus", "break", "complete"]).optional(),
  pomodoroPhaseStartedAt: z.number().finite().positive().optional(),
  pomodoroPhaseElapsedMs: z.number().finite().nonnegative().optional(),
  pomodoroFocusElapsedMs: z.number().finite().nonnegative().optional(),
}).strict();

const storedMarkSchema = z.object({
  id: boundedIdSchema,
  subjectId: boundedIdSchema,
  subjectName: z.string().max(60).optional(),
  type: z.string().trim().min(1).max(60),
  title: z.string().max(60).optional(),
  score: z.number().finite().min(0).max(100_000),
  total: z.number().finite().positive().max(100_000),
  date: localDateSchema,
}).strict().refine((mark) => mark.score <= mark.total, { message: "Score cannot exceed total marks." });

const studyDataV1Schema = z.object({
  schemaVersion: z.literal(1),
  profile: z.object({
    college: z.string().max(100),
    branch: z.string().max(80),
    semester: z.string().max(12),
  }).strict(),
  subjects: z.array(storedSubjectSchema).max(100),
  tasks: z.array(storedTaskSchema).max(500),
  sessions: z.array(storedSessionSchema).max(5_000),
  marks: z.array(storedMarkSchema).max(2_000),
  activeSession: storedSessionSchema.nullable(),
  selection: z.object({
    subjectId: z.string().max(120),
    mode: sessionModeSchema,
    minutes: z.number().int().min(5).max(240),
  }).strict(),
  dailyAvailableHours: z.number().min(1).max(12),
  planGeneratedAt: z.number().finite().nonnegative().nullable(),
  planHorizonDays: z.union([z.literal(7), z.literal(14)]),
}).strict();

const dayOfWeekSchema = z.number().int().min(0).max(6);
const timeOfDaySchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

const weeklyBlockSchema = z.object({
  id: boundedIdSchema,
  title: z.string().trim().min(1).max(120),
  daysOfWeek: z.array(dayOfWeekSchema).min(1).max(7).refine((days) => new Set(days).size === days.length),
  startTime: timeOfDaySchema,
  endTime: timeOfDaySchema,
  location: z.string().max(120).optional().default(""),
}).strict().refine((entry) => entry.startTime < entry.endTime, { message: "End time must be after start time." });

export const timetableEntrySchema = weeklyBlockSchema.extend({
  subjectId: boundedIdSchema.optional(),
});

export const scheduleConstraintsSchema = z.object({
  preferredStartTime: timeOfDaySchema,
  preferredEndTime: timeOfDaySchema,
  commuteBufferMinutes: z.number().int().min(0).max(180),
  breakMinutes: z.number().int().min(0).max(60),
  personalNotes: z.string().max(2_000),
  fixedCommitments: z.array(weeklyBlockSchema).max(50),
}).strict().refine((constraints) => constraints.preferredStartTime < constraints.preferredEndTime, {
  message: "Preferred end time must be after start time.",
});

const studyDataV2Schema = studyDataV1Schema.extend({
  schemaVersion: z.literal(2),
  timetable: z.array(timetableEntrySchema).max(100),
  scheduleConstraints: scheduleConstraintsSchema,
});

const attendanceSettingsSchema = z.object({
  termStartDate: localDateSchema,
  termEndDate: localDateSchema,
}).strict().refine((settings) => !settings.termStartDate || !settings.termEndDate || settings.termStartDate < settings.termEndDate, {
  message: "Term end date must follow its start date.",
});

const attendanceRequirementSchema = z.object({
  subjectId: boundedIdSchema,
  requirement: z.number().min(0.5).max(1),
}).strict();

const attendanceAnchorSchema = z.object({
  subjectId: boundedIdSchema,
  asOfDate: localDateSchema,
  attended: z.number().int().min(0).max(10_000),
  held: z.number().int().min(0).max(10_000),
}).strict().refine((anchor) => anchor.asOfDate && anchor.held > 0 && anchor.attended <= anchor.held, {
  message: "Official attendance must have a date, at least one held class, and no more attended classes than held classes.",
});

const attendanceRecordSchema = z.object({
  id: boundedIdSchema,
  slotId: boundedIdSchema,
  subjectId: boundedIdSchema,
  date: localDateSchema,
  state: z.enum(["present", "absent", "unconfirmed", "excused", "class_not_held"]),
  source: z.enum(["confirm_notification", "manual", "review"]).default("review"),
  finalizedByUser: z.boolean().default(true),
}).strict();

const calendarEventSchema = z.object({
  id: boundedIdSchema,
  subjectId: boundedIdSchema,
  title: z.string().trim().min(1).max(160),
  type: z.enum(["quiz", "test", "assignment", "lab_submission"]),
  date: localDateSchema.refine(Boolean, { message: "An event date is required." }),
  time: timeOfDaySchema.optional(),
  topics: z.string().max(1_000).default(""),
}).strict();

const dayCheckInSchema = z.object({
  date: localDateSchema.refine(Boolean, { message: "A review date is required." }),
  answer: z.enum(["yes", "no", "without_session"]),
  updatedAt: z.number().finite().nonnegative(),
}).strict();

const studyDataV3Schema = studyDataV2Schema.extend({
  schemaVersion: z.literal(3),
  attendanceSettings: attendanceSettingsSchema,
  attendanceRequirements: z.array(attendanceRequirementSchema).max(100),
  attendanceAnchors: z.array(attendanceAnchorSchema).max(100),
  attendanceRecords: z.array(attendanceRecordSchema).max(10_000),
  calendarEvents: z.array(calendarEventSchema).max(1_000),
  dayCheckIns: z.array(dayCheckInSchema).max(5_000),
});

const studyDataV4Schema = studyDataV3Schema.extend({
  schemaVersion: z.literal(4),
  profile: studyDataV3Schema.shape.profile.extend({
    institutionType: z.enum(["college", "school"]).optional(),
    fullName: z.string().max(80).optional(),
    school: z.string().max(100).optional(),
    grade: z.string().max(20).optional(),
    board: z.string().max(60).optional(),
  }).strict(),
  sessions: z.array(storedSessionV4Schema).max(5_000),
  activeSession: storedSessionV4Schema.nullable(),
  selection: z.object({
    subjectId: z.string().max(120),
    mode: sessionModeSchema,
    minutes: z.number().int().min(5).max(240),
    timerMode: z.enum(["standard", "pomodoro"]).default("standard"),
    timerModeDefaultUpdated: z.boolean().default(true),
    pomodoroWorkMinutes: z.union([z.literal(25), z.literal(50)]).default(25),
    pomodoroBreakMinutes: z.number().int().min(5).max(15).default(5),
    pomodoroBreakCustom: z.boolean().default(false),
    pomodoroMaxBreaks: z.number().int().min(0).max(4).default(2),
  }).strict(),
  generalTasks: z.array(z.object({
    id: boundedIdSchema,
    title: z.string().trim().min(1).max(120),
    done: z.boolean(),
    createdAt: z.number().finite().nonnegative().optional(),
    fromSession: z.boolean().optional(),
  }).strict()).max(2_000).default([]),
  preferences: z.object({
    bestFocusReminderEnabled: z.boolean().default(false),
    reminderSentDate: localDateSchema.default(""),
    sessionNotificationsEnabled: z.boolean().default(false),
    sessionSoundsEnabled: z.boolean().default(false),
  }).strict().default({}),
});

const studyDataV5Schema = studyDataV4Schema.extend({
  schemaVersion: z.literal(5),
  timetablePeriod: z.object({
    label: z.string().trim().max(80).default(""),
    startDate: localDateSchema.default(""),
    endDate: localDateSchema.default(""),
  }).strict().default({}).refine((period) => !period.startDate || !period.endDate || period.startDate < period.endDate, {
    message: "Term end date must follow its start date.",
  }),
});

// Older local-account backups remain restorable as new timetable metadata is added.
export const studyDataSchema = z.union([studyDataV1Schema, studyDataV2Schema, studyDataV3Schema, studyDataV4Schema, studyDataV5Schema]);
