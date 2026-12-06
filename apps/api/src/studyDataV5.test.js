import test from "node:test";
import assert from "node:assert/strict";
import { studyDataSchema } from "../../../packages/shared/src/index.js";

const base = {
  schemaVersion: 5,
  profile: { college: "", branch: "", semester: "", institutionType: "college", fullName: "", school: "", grade: "", board: "" },
  subjects: [], tasks: [], sessions: [], marks: [], activeSession: null,
  selection: { subjectId: "", mode: "screen", minutes: 50 },
  dailyAvailableHours: 3, planGeneratedAt: null, planHorizonDays: 7,
  timetable: [],
  scheduleConstraints: { preferredStartTime: "06:00", preferredEndTime: "22:00", commuteBufferMinutes: 20, breakMinutes: 10, personalNotes: "", fixedCommitments: [] },
  attendanceSettings: { termStartDate: "", termEndDate: "" },
  attendanceRequirements: [], attendanceAnchors: [], attendanceRecords: [], calendarEvents: [], dayCheckIns: [],
  timetablePeriod: { label: "Semester 2 · 2026", startDate: "2026-01-01", endDate: "2026-06-30" },
};

test("study data v5 preserves semester timetable metadata", () => {
  const parsed = studyDataSchema.parse(base);
  assert.equal(parsed.schemaVersion, 5);
  assert.deepEqual(parsed.timetablePeriod, base.timetablePeriod);
});

test("study data v5 rejects a term ending before it starts", () => {
  const parsed = studyDataSchema.safeParse({
    ...base,
    timetablePeriod: { label: "Invalid term", startDate: "2026-08-01", endDate: "2026-07-31" },
  });
  assert.equal(parsed.success, false);
});
