export function getBestFocusWindow(sessions = [], minimumSamples = 3) {
  const groups = new Map();
  for (const session of sessions) {
    if (!session.focusRating || !Number.isFinite(Number(session.startedAt))) continue;
    const start = Math.floor(new Date(session.startedAt).getHours() / 2) * 2;
    const ratings = groups.get(start) ?? [];
    ratings.push(Number(session.focusRating));
    groups.set(start, ratings);
  }
  return [...groups.entries()]
    .filter(([, ratings]) => ratings.length >= minimumSamples)
    .map(([start, ratings]) => ({
      start,
      end: start + 2,
      average: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length,
      count: ratings.length,
    }))
    .sort((a, b) => b.average - a.average || b.count - a.count || a.start - b.start)[0] ?? null;
}

export function isWithinFocusWindow(date, window) {
  if (!window) return false;
  const minute = date.getHours() * 60 + date.getMinutes();
  return minute >= window.start * 60 && minute < window.end * 60;
}

export function focusWindowLabel(window) {
  if (!window) return "More ratings needed";
  const format = (hour) => `${String(hour % 24).padStart(2, "0")}:00`;
  return `${format(window.start)}–${format(window.end)}`;
}
