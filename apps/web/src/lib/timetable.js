import { toDateKey } from "../state/appSlice.js";

const DAY_NAMES = new Map([
  ["sun", 0], ["sunday", 0], ["mon", 1], ["monday", 1], ["tue", 2], ["tues", 2], ["tuesday", 2],
  ["wed", 3], ["wednesday", 3], ["thu", 4], ["thur", 4], ["thurs", 4], ["thursday", 4],
  ["fri", 5], ["friday", 5], ["sat", 6], ["saturday", 6],
]);
const DAY_PATTERN = /\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tues|Tue|Wed|Thurs|Thu|Fri|Sat)\b/gi;
const TIME_PATTERN = /\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\b/gi;

function normalizeTime(value) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(String(value).trim());
  if (!match) return "";
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3]?.toUpperCase();
  if (minutes > 59 || hours > (meridiem ? 12 : 23) || (meridiem && hours === 0)) return "";
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function csvCells(line) {
  const cells = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && line[index + 1] === '"' && quoted) {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  cells.push(value.trim());
  return cells;
}

function daysFrom(value) {
  const found = [];
  for (const match of String(value).matchAll(DAY_PATTERN)) {
    const day = DAY_NAMES.get(match[0].toLowerCase());
    if (day !== undefined && !found.includes(day)) found.push(day);
  }
  return found.sort((left, right) => left - right);
}

function makeEntry({ title, daysOfWeek, startTime, endTime, location = "" }) {
  const cleanTitle = title.trim().replace(/^[,;|\s-]+|[,;|\s-]+$/g, "").replace(/\s{2,}/g, " ");
  if (!cleanTitle || !daysOfWeek.length || !startTime || !endTime || startTime >= endTime) return null;
  return { title: cleanTitle.slice(0, 120), daysOfWeek, startTime, endTime, location: location.trim().slice(0, 120) };
}

function parseCsv(lines) {
  if (lines.length < 2) return [];
  const headers = csvCells(lines[0]).map((cell) => cell.toLowerCase().replace(/[^a-z]/g, ""));
  const findHeader = (...names) => headers.findIndex((header) => names.includes(header));
  const dayIndex = findHeader("day", "days", "weekday", "weekdays");
  const startIndex = findHeader("start", "starttime", "from");
  const endIndex = findHeader("end", "endtime", "to");
  const titleIndex = findHeader("subject", "course", "class", "title", "topic");
  const locationIndex = findHeader("location", "room", "venue");
  const hasHeader = dayIndex >= 0 && startIndex >= 0 && endIndex >= 0 && titleIndex >= 0;
  const rows = hasHeader ? lines.slice(1) : lines;
  return rows.map((line) => {
    const cells = csvCells(line);
    const dayValue = cells[hasHeader ? dayIndex : 0] ?? "";
    const start = normalizeTime(cells[hasHeader ? startIndex : 1] ?? "");
    const end = normalizeTime(cells[hasHeader ? endIndex : 2] ?? "");
    const title = cells[hasHeader ? titleIndex : 3] ?? "";
    const location = cells[hasHeader ? locationIndex : 4] ?? "";
    return makeEntry({ title, daysOfWeek: daysFrom(dayValue), startTime: start, endTime: end, location });
  }).filter(Boolean);
}

function parseTextRows(lines) {
  const entries = [];
  for (const line of lines) {
    const daysOfWeek = daysFrom(line);
    const times = [...line.matchAll(TIME_PATTERN)].map((match) => ({ raw: match[1], index: match.index, end: match.index + match[0].length }));
    if (!daysOfWeek.length || times.length < 2) continue;
    const firstTime = times[0];
    const secondTime = times[1];
    const startTime = normalizeTime(firstTime.raw);
    const endTime = normalizeTime(secondTime.raw);
    const title = line.replace(DAY_PATTERN, " ").replace(TIME_PATTERN, " ");
    const entry = makeEntry({ title, daysOfWeek, startTime, endTime });
    if (entry) entries.push(entry);
  }
  return entries;
}

export function parseScheduleText(value) {
  const lines = String(value ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 400);
  if (!lines.length) return [];
  const csvEntries = parseCsv(lines);
  return csvEntries.length ? csvEntries : parseTextRows(lines);
}

export function buildUpcomingClasses(timetable, numberOfDays = 7, now = new Date()) {
  const results = [];
  const today = toDateKey(now);
  for (let offset = 0; offset < numberOfDays; offset += 1) {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    const day = date.getDay();
    const dateKey = toDateKey(date);
    for (const entry of timetable) {
      if (!entry.daysOfWeek?.includes(day)) continue;
      if (dateKey === today && entry.endTime <= `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`) continue;
      results.push({
        ...entry,
        dateKey,
        dayLabel: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }),
      });
    }
  }
  return results.sort((left, right) => `${left.dateKey}T${left.startTime}`.localeCompare(`${right.dateKey}T${right.startTime}`));
}

export function weekdayName(day) {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day] ?? "";
}
