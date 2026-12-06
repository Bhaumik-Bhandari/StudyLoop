import { toDateKey } from "../state/appSlice.js";

export function getStreakSummary(sessions = [], now = new Date()) {
  const days = new Set(sessions
    .map((session) => new Date(session.startedAt ?? session.endedAt ?? NaN))
    .filter((date) => Number.isFinite(date.getTime()))
    .map(toDateKey));

  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  const today = toDateKey(cursor);
  if (!days.has(today)) cursor.setDate(cursor.getDate() - 1);

  let current = 0;
  while (days.has(toDateKey(cursor))) {
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let previous = null;
  for (const day of sorted) {
    const date = new Date(`${day}T00:00:00`);
    const gap = previous ? Math.round((date - previous) / 86_400_000) : null;
    run = gap === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }

  return { current, longest, studiedToday: days.has(today), studyDays: days.size };
}
