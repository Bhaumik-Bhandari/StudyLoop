import assert from "node:assert/strict";
import test from "node:test";
import { studyDataSchema } from "../../../../packages/shared/src/index.js";
import { getStudyDataSnapshot } from "./studyData.js";

test("account study snapshots preserve general tasks and validate as the current backup schema", () => {
  const generalTasks = [{ id: "todo-1", title: "Review the lecture notes", done: false, createdAt: 1_800_000_000_000, fromSession: true }];
  const state = {
    profile: { institutionType: "school", fullName: "Riya", school: "North School", grade: "10", board: "CBSE", college: "", branch: "", semester: "" },
    subjects: [], tasks: [], generalTasks, sessions: [], marks: [], timetable: [],
    timetablePeriod: { label: "Term 2", startDate: "2026-01-01", endDate: "2026-06-30" },
    scheduleConstraints: { preferredStartTime: "06:00", preferredEndTime: "22:00", commuteBufferMinutes: 20, breakMinutes: 10, personalNotes: "", fixedCommitments: [] },
    attendanceSettings: { termStartDate: "", termEndDate: "" }, attendanceRequirements: [], attendanceAnchors: [], attendanceRecords: [], calendarEvents: [], dayCheckIns: [],
    activeSession: null,
    selection: { subjectId: "", mode: "paper", minutes: 50, timerMode: "pomodoro", timerModeDefaultUpdated: true, pomodoroWorkMinutes: 25, pomodoroBreakMinutes: 8, pomodoroBreakCustom: false, pomodoroMaxBreaks: 2 },
    dailyAvailableHours: 3, planGeneratedAt: null, planHorizonDays: 7,
    preferences: { bestFocusReminderEnabled: false, reminderSentDate: "", sessionNotificationsEnabled: false, sessionSoundsEnabled: false },
  };

  const snapshot = getStudyDataSnapshot(state);
  const parsed = studyDataSchema.parse(snapshot);
  assert.deepEqual(parsed.generalTasks, generalTasks);
  assert.equal(parsed.schemaVersion, 5);
});
