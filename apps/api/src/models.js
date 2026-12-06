import mongoose from "mongoose";

const { Schema } = mongoose;

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, index: true, maxlength: 254 },
  displayName: { type: String, trim: true, maxlength: 40, default: "" },
  emailVerifiedAt: { type: Date, default: null },
  emailVerificationTokenHash: { type: String, default: null, select: false },
  emailVerificationExpiresAt: { type: Date, default: null, select: false },
  passwordResetTokenHash: { type: String, default: null, select: false },
  passwordResetExpiresAt: { type: Date, default: null, select: false },
  passwordSalt: { type: String, required: true, select: false },
  passwordHash: { type: String, required: true, select: false },
  storageConsentAt: { type: Date, required: true },
  storageConsentVersion: { type: String, required: true },
  geminiInteractionId: { type: String, default: null, maxlength: 200, select: false },
}, { timestamps: true, strict: "throw" });

const authSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true, strict: "throw" });

const studyDataSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, unique: true, index: true },
  schemaVersion: { type: Number, required: true, enum: [1, 2, 3, 4, 5] },
  data: { type: Schema.Types.Mixed, required: true },
  syncEnabled: { type: Boolean, default: false },
}, { timestamps: true, strict: "throw" });

const sectionClassSchema = new Schema({
  subjectName: { type: String, required: true, trim: true, maxlength: 120 },
  dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
  startTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
  type: { type: String, enum: ["lecture", "lab", "tutorial"], default: "lecture" },
  room: { type: String, trim: true, maxlength: 120, default: "" },
  version: { type: Number, min: 1, default: 1 },
}, { _id: true, strict: "throw" });

const sectionSchema = new Schema({
  college: { type: String, required: true, trim: true, maxlength: 100 },
  branch: { type: String, required: true, trim: true, maxlength: 80 },
  semester: { type: String, required: true, trim: true, maxlength: 12 },
  name: { type: String, required: true, trim: true, maxlength: 40 },
  joinCode: { type: String, required: true, unique: true, index: true, minlength: 10, maxlength: 10 },
  memberIds: [{ type: Schema.Types.ObjectId, required: true }],
  peerCheckEnabled: { type: Boolean, default: false },
  createdBy: { type: Schema.Types.ObjectId, required: true },
  timetable: { type: [sectionClassSchema], default: [] },
}, { timestamps: true, strict: "throw" });

const focusSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  clientSessionId: { type: String, required: true, maxlength: 120 },
  startedAt: { type: Date, required: true },
  endedAt: { type: Date, default: null },
  plannedMinutes: { type: Number, required: true, min: 5, max: 240 },
  mode: { type: String, enum: ["screen", "paper"], required: true },
  status: { type: String, enum: ["running", "paused", "completed"], required: true },
  activeSince: { type: Date, default: null },
  accumulatedFocusMs: { type: Number, min: 0, default: 0 },
  focusMinutes: { type: Number, min: 0, max: 720, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, strict: "throw" });
focusSessionSchema.index({ userId: 1, clientSessionId: 1 }, { unique: true });
focusSessionSchema.index({ userId: 1, isActive: 1 }, { unique: true, partialFilterExpression: { isActive: true } });
focusSessionSchema.index({ userId: 1, endedAt: -1 });

const rateLimitBucketSchema = new Schema({
  keyHash: { type: String, required: true, maxlength: 64 },
  windowStart: { type: Date, required: true },
  count: { type: Number, required: true, min: 1 },
  expiresAt: { type: Date, required: true },
}, { timestamps: false, strict: "throw" });
rateLimitBucketSchema.index({ keyHash: 1, windowStart: 1 }, { unique: true });
rateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const streakGroupSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  joinCode: { type: String, required: true, unique: true, index: true, minlength: 10, maxlength: 10 },
  ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
  memberIds: { type: [{ type: Schema.Types.ObjectId, required: true }], validate: { validator: (value) => value.length >= 1 && value.length <= 5, message: "Streak groups support 2 to 5 members." } },
  dailyGoalMinutes: { type: Number, required: true, min: 20, max: 120, default: 20 },
  streakMode: { type: String, enum: ["everyone", "four-fifths"], default: "everyone" },
  timezone: { type: String, required: true, maxlength: 80 },
}, { timestamps: true, strict: "throw" });
streakGroupSchema.index({ memberIds: 1 });

export const User = mongoose.models.StudyLoopUser ?? mongoose.model("StudyLoopUser", userSchema);
export const AuthSession = mongoose.models.StudyLoopAuthSession ?? mongoose.model("StudyLoopAuthSession", authSessionSchema);
export const StudyData = mongoose.models.StudyLoopStudyData ?? mongoose.model("StudyLoopStudyData", studyDataSchema);
export const Section = mongoose.models.StudyLoopSection ?? mongoose.model("StudyLoopSection", sectionSchema);
export const FocusSession = mongoose.models.StudyLoopFocusSession ?? mongoose.model("StudyLoopFocusSession", focusSessionSchema);
export const RateLimitBucket = mongoose.models.StudyLoopRateLimitBucket ?? mongoose.model("StudyLoopRateLimitBucket", rateLimitBucketSchema);
export const StreakGroup = mongoose.models.StudyLoopStreakGroup ?? mongoose.model("StudyLoopStreakGroup", streakGroupSchema);
