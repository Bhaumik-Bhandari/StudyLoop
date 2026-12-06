import test from "node:test";
import assert from "node:assert/strict";
import { studyDataSchema } from "../../../packages/shared/src/index.js";

const base = {
  schemaVersion: 4,
  profile: { college: "", branch: "", semester: "" }, subjects: [], tasks: [], sessions: [], marks: [],
  activeSession: null,
  selection: { subjectId: "", mode: "screen", minutes: 50, timerMode: "pomodoro", pomodoroWorkMinutes: 25, pomodoroBreakMinutes: 5 },
  dailyAvailableHours: 3, planGeneratedAt: null, planHorizonDays: 7,
  timetable: [], scheduleConstraints: { preferredStartTime: "06:00", preferredEndTime: "22:00", commuteBufferMinutes: 20, breakMinutes: 10, personalNotes: "", fixedCommitments: [] },
  attendanceSettings: { termStartDate: "", termEndDate: "" }, attendanceRequirements: [], attendanceAnchors: [], attendanceRecords: [], calendarEvents: [], dayCheckIns: [],
  preferences: { bestFocusReminderEnabled: false, reminderSentDate: "" },
};

test("study data v4 preserves Pomodoro preferences and reminder state", () => {
  const parsed = studyDataSchema.parse(base);
  assert.equal(parsed.selection.timerMode, "pomodoro");
  assert.equal(parsed.preferences.bestFocusReminderEnabled, false);
});

test("study data v4 accepts ratio-based breaks and session/general task handoff", () => {
  const parsed = studyDataSchema.parse({
    ...base,
    selection: { ...base.selection, pomodoroBreakMinutes: 8, pomodoroBreakCustom: false },
    generalTasks: [{ id: "todo-1", title: "Review notes", done: false, createdAt: 1_800_000_000_000, fromSession: true }],
    sessions: [{
      id: "session-1", subjectId: "maths", subjectName: "Maths", mode: "paper", plannedMinutes: 50,
      actualMinutes: 22, focusRating: 4, startedAt: 1_800_000_000_000, endedAt: 1_800_001_320_000,
      timerMode: "pomodoro", pomodoroWorkMinutes: 25, pomodoroBreakMinutes: 8,
      sessionTasks: [{ id: "session-task-1", title: "Finish exercise 4", done: true }],
    }],
  });
  assert.equal(parsed.selection.pomodoroBreakMinutes, 8);
  assert.equal(parsed.generalTasks[0].fromSession, true);
  assert.equal(parsed.sessions[0].sessionTasks[0].done, true);
});

test("study data v4 validates an active Pomodoro phase", () => {
  const parsed = studyDataSchema.safeParse({
    ...base,
    activeSession: {
      id: "session-1", subjectId: "maths", subjectName: "Maths", mode: "screen", plannedMinutes: 50,
      startedAt: 1_800_000_000_000, pausedAt: null, timerMode: "pomodoro", pomodoroWorkMinutes: 25,
      pomodoroBreakMinutes: 5, pomodoroPhase: "focus", pomodoroPhaseStartedAt: 1_800_000_000_000, pomodoroPhaseElapsedMs: 0,
    },
  });
  assert.equal(parsed.success, true);
  assert.equal(studyDataSchema.safeParse({ ...base, preferences: { bestFocusReminderEnabled: "yes", reminderSentDate: "" } }).success, false);
});
