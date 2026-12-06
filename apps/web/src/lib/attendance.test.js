import test from "node:test";
import assert from "node:assert/strict";
import { getAttendanceOverview, getRecentSubjectOccurrences } from "./attendance.js";

const subject = { id: "dbms", name: "DBMS" };
const monday = new Date(2026, 10, 30, 12, 0);
const slot = (id, startTime, endTime, day = 1) => ({ id, title: "DBMS", subjectId: "dbms", daysOfWeek: [day], startTime, endTime });

test("attendance range treats unconfirmed as missed low and present high; cancelled classes leave denominator", () => {
  const timetable = [slot("here", "08:00", "09:00"), slot("unknown", "09:00", "10:00"), slot("cancelled", "10:00", "11:00"), slot("missed", "11:00", "12:00")];
  const attendanceRecords = [
    { slotId: "here", date: "2026-11-30", state: "present" },
    { slotId: "cancelled", date: "2026-11-30", state: "class_not_held" },
    { slotId: "missed", date: "2026-11-30", state: "absent" },
  ];
  const [row] = getAttendanceOverview({ subjects: [subject], timetable, attendanceRecords, attendanceSettings: { termStartDate: "2026-11-30", termEndDate: "2026-12-31" }, now: monday });
  assert.equal(row.held, 3);
  assert.equal(row.attended, 1);
  assert.equal(row.unconfirmed, 1);
  assert.equal(Math.floor(row.lowPercent), 33);
  assert.equal(Math.floor(row.highPercent), 66);
});

test("official portal anchor counts only later classes and safe-bunk guidance uses low estimate", () => {
  const timetable = [slot("history", "08:00", "09:00"), slot("future-one", "14:00", "15:00"), slot("future-two", "15:00", "16:00")];
  const [row] = getAttendanceOverview({
    subjects: [subject],
    timetable,
    attendanceAnchors: [{ subjectId: "dbms", asOfDate: "2026-11-29", attended: 8, held: 8 }],
    attendanceRecords: [{ slotId: "history", date: "2026-11-30", state: "absent" }],
    attendanceSettings: { termStartDate: "", termEndDate: "2026-12-31" },
    now: monday,
  });
  assert.equal(row.held, 9);
  assert.equal(row.attended, 8);
  assert.equal(row.lowPercent, 8 / 9 * 100);
  assert.equal(row.safeBunks, 4);
  assert.equal(row.remainingClasses, 14);
});

test("safe-bunk calculation matches the spec example using all remaining classes", () => {
  const timetable = [{ ...slot("daily", "08:00", "09:00"), daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }];
  const [row] = getAttendanceOverview({
    subjects: [subject],
    timetable,
    attendanceAnchors: [{ subjectId: "dbms", asOfDate: "2026-11-29", attended: 21, held: 30 }],
    attendanceSettings: { termStartDate: "", termEndDate: "2026-12-18" },
    now: new Date(2026, 10, 29, 0, 0),
  });
  assert.equal(row.lowPercent, 70);
  assert.equal(row.remainingClasses, 20);
  assert.equal(row.safeBunks, 3);
  assert.equal(row.recoveryClasses, 6);
  assert.equal(row.recoveryReachable, true);
});

test("recovery guidance reports when the target cannot be reached before semester end", () => {
  const timetable = [slot("monday", "08:00", "09:00", 1)];
  const [row] = getAttendanceOverview({
    subjects: [subject],
    timetable,
    attendanceAnchors: [{ subjectId: "dbms", asOfDate: "2026-11-29", attended: 0, held: 10 }],
    attendanceSettings: { termStartDate: "", termEndDate: "2026-12-01" },
    now: new Date(2026, 10, 29, 0, 0),
  });
  assert.equal(row.recoveryClasses, 30);
  assert.equal(row.remainingClasses, 1);
  assert.equal(row.recoveryReachable, false);
});

test("recent subject history respects portal anchor and returns editable attendance state", () => {
  const history = getRecentSubjectOccurrences({
    subject,
    subjects: [subject],
    timetable: [slot("monday", "08:00", "09:00", 1), slot("tuesday", "09:00", "10:00", 2)],
    attendanceRecords: [{ slotId: "tuesday", date: "2026-12-01", state: "absent" }],
    anchor: { subjectId: "dbms", asOfDate: "2026-11-30", attended: 8, held: 8 },
    attendanceSettings: { termStartDate: "2026-11-01", termEndDate: "2026-12-31" },
    now: new Date(2026, 11, 1, 12, 0),
  });
  assert.equal(history.length, 1);
  assert.equal(history[0].date, "2026-12-01");
  assert.equal(history[0].state, "absent");
});

test("classes outside the entered semester do not inflate historical attendance", () => {
  const timetable = [slot("end-of-term", "08:00", "09:00")];
  const [row] = getAttendanceOverview({
    subjects: [subject],
    timetable,
    attendanceSettings: { termStartDate: "2026-11-30", termEndDate: "2026-11-30" },
    now: new Date(2026, 11, 7, 12, 0),
  });
  assert.equal(row.held, 1);
});
