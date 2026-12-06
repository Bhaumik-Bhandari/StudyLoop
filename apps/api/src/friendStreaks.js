export function dateKeyForZone(date, zone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const result = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${result.year}-${result.month}-${result.day}`;
}

export function addDays(key, amount) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function streakFrom(goalDays, todayKey) {
  let cursor = goalDays.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let count = 0;
  while (goalDays.has(cursor)) { count += 1; cursor = addDays(cursor, -1); }
  return count;
}
