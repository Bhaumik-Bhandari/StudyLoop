export const todayKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function localDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return null;
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) || todayKey(date) !== value ? null : date;
}

const minutes = (value) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? "")) return NaN;
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
};

export function listClassOccurrences(timetable, fromDate, toDate) {
  const first = localDate(fromDate);
  const last = localDate(toDate);
  if (!first || !last || first > last) return [];
  const entries = Array.isArray(timetable) ? timetable : [];
  const result = [];
  const cursor = new Date(first);
  while (cursor <= last) {
    const date = todayKey(cursor);
    const day = cursor.getDay();
    for (const slot of entries) {
      if (!Array.isArray(slot.daysOfWeek) || !slot.daysOfWeek.includes(day)) continue;
      const startMinute = minutes(slot.startTime);
      const endMinute = minutes(slot.endTime);
      if (!slot.id || !slot.title?.trim() || !Number.isFinite(startMinute) || !Number.isFinite(endMinute) || endMinute <= startMinute) continue;
      result.push({
        id: `${slot.id}:${date}`,
        slotId: slot.id,
        date,
        dayOfWeek: day,
        title: slot.title,
        subjectId: slot.subjectId ?? "",
        startTime: slot.startTime,
        endTime: slot.endTime,
        location: slot.location ?? "",
        startMinute,
        endMinute,
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return result.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title));
}

export function getRecentSubjectOccurrences({ subject, subjects = [], timetable = [], attendanceRecords = [], anchor, attendanceSettings = {}, now = new Date(), limit = 8 }) {
  if (!subject || !Number.isInteger(limit) || limit < 1) return [];
  const today = todayKey(now);
  const firstDate = anchor?.asOfDate
    ? (() => { const date = localDate(anchor.asOfDate); date?.setDate(date.getDate() + 1); return date ? todayKey(date) : ""; })()
    : attendanceSettings.termStartDate;
  if (!firstDate) return [];

  const lastDate = attendanceSettings.termEndDate && attendanceSettings.termEndDate < today
    ? attendanceSettings.termEndDate
    : today;
  if (firstDate > lastDate) return [];

  const recentStart = new Date(`${today}T12:00:00`);
  recentStart.setDate(recentStart.getDate() - 55);
  const fromDate = firstDate > todayKey(recentStart) ? firstDate : todayKey(recentStart);
  const linkedSlots = timetable.filter((slot) => subjectForSlot(slot, subjects) === subject.id);
  const records = new Map(attendanceRecords.map((record) => [`${record.slotId}:${record.date}`, record]));
  const currentMinute = now.getHours() * 60 + now.getMinutes();

  return listClassOccurrences(linkedSlots, fromDate, lastDate)
    .filter((occurrence) => occurrence.date < today || occurrence.endMinute <= currentMinute)
    .slice(-limit)
    .map((occurrence) => ({ ...occurrence, state: records.get(occurrence.id)?.state ?? "unconfirmed" }));
}

function subjectForSlot(slot, subjects) {
  if (slot.subjectId && subjects.some((subject) => subject.id === slot.subjectId)) return slot.subjectId;
  const title = slot.title.trim().toLocaleLowerCase();
  return subjects.find((subject) => subject.name.trim().toLocaleLowerCase() === title)?.id ?? "";
}

export function getAttendanceOverview({
  subjects = [],
  timetable = [],
  attendanceRecords = [],
  attendanceAnchors = [],
  attendanceRequirements = [],
  attendanceSettings = { termStartDate: "", termEndDate: "" },
  profile = {},
  now = new Date(),
}) {
  const schoolMode = profile.institutionType === "school";
  const today = todayKey(now);
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const recordMap = new Map(attendanceRecords.map((record) => [`${record.slotId}:${record.date}`, record]));
  const anchorMap = new Map(attendanceAnchors.map((anchor) => [anchor.subjectId, anchor]));
  const requirementMap = new Map(attendanceRequirements.map((entry) => [entry.subjectId, entry.requirement]));

  return subjects.map((subject) => {
    const linkedSlots = timetable.filter((slot) => subjectForSlot(slot, subjects) === subject.id);
    const anchor = anchorMap.get(subject.id);
    const historyStart = anchor?.asOfDate
      ? (() => { const date = localDate(anchor.asOfDate); date?.setDate(date.getDate() + 1); return date ? todayKey(date) : ""; })()
      : attendanceSettings.termStartDate;
    const endDate = attendanceSettings.termEndDate || today;
    const historyEnd = endDate < today ? endDate : today;
    const history = historyStart && historyStart <= historyEnd
      ? listClassOccurrences(linkedSlots, historyStart, historyEnd)
      : [];

    let held = Number(anchor?.held ?? 0);
    let attended = Number(anchor?.attended ?? 0);
    let unconfirmed = 0;
    for (const occurrence of history) {
      if (occurrence.date === today && occurrence.endMinute > currentMinute) continue;
      const record = recordMap.get(occurrence.id);
      if (record?.state === "class_not_held" || record?.state === "excused") continue;
      held += 1;
      if (record?.state === "present") attended += 1;
      else if (record?.state !== "absent") unconfirmed += 1;
    }

    const future = attendanceSettings.termEndDate && attendanceSettings.termEndDate >= today
      ? listClassOccurrences(linkedSlots, today, endDate).filter((occurrence) => {
        return occurrence.date > today || occurrence.startMinute > currentMinute;
      }).filter((occurrence) => recordMap.get(occurrence.id)?.state !== "class_not_held" && recordMap.get(occurrence.id)?.state !== "excused")
      : [];
    const requirement = schoolMode ? null : Number(requirementMap.get(subject.id) ?? 0.75);
    const lowPercent = held > 0 ? (attended / held) * 100 : null;
    const highPercent = held > 0 ? ((attended + unconfirmed) / held) * 100 : null;
    const safeBunks = !schoolMode && linkedSlots.length > 0 && held > 0 && attendanceSettings.termEndDate
      ? Math.max(0, Math.min(future.length, Math.floor(attended + future.length - requirement * (held + future.length) + 1e-9)))
      : null;
    const recoveryClasses = !schoolMode && held > 0 && lowPercent !== null && lowPercent < requirement * 100
      ? requirement < 1
        ? Math.ceil((requirement * held - attended) / (1 - requirement) - 1e-9)
        : null
      : schoolMode ? null : 0;
    const recoveryReachable = recoveryClasses !== null && recoveryClasses <= future.length;

    return {
      subjectId: subject.id,
      subjectName: subject.name,
      requirement,
      attended,
      held,
      unconfirmed,
      lowPercent,
      highPercent,
      safeBunks,
      recoveryClasses,
      recoveryReachable,
      remainingClasses: linkedSlots.length > 0 && attendanceSettings.termEndDate ? future.length : null,
      hasSchedule: linkedSlots.length > 0,
      hasBaseline: Boolean(anchor || attendanceSettings.termStartDate),
    };
  });
}
