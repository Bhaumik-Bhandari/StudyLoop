import test from "node:test";
import assert from "node:assert/strict";
import { focusWindowLabel, getBestFocusWindow, isWithinFocusWindow } from "./focusInsights.js";

test("best rated focus window requires enough ratings and selects the strongest average", () => {
  const sessions = [
    { startedAt: new Date(2026, 0, 1, 6).getTime(), focusRating: 5 },
    { startedAt: new Date(2026, 0, 2, 7).getTime(), focusRating: 4 },
    { startedAt: new Date(2026, 0, 3, 6).getTime(), focusRating: 5 },
    { startedAt: new Date(2026, 0, 1, 14).getTime(), focusRating: 3 },
  ];
  const best = getBestFocusWindow(sessions);
  assert.deepEqual(best, { start: 6, end: 8, average: 14 / 3, count: 3 });
  assert.equal(getBestFocusWindow(sessions.slice(0, 2)), null);
  assert.equal(focusWindowLabel(best), "06:00–08:00");
});

test("focus reminder window uses local time and excludes its ending hour", () => {
  const window = { start: 6, end: 8 };
  assert.equal(isWithinFocusWindow(new Date(2026, 0, 1, 6, 0), window), true);
  assert.equal(isWithinFocusWindow(new Date(2026, 0, 1, 7, 59), window), true);
  assert.equal(isWithinFocusWindow(new Date(2026, 0, 1, 8, 0), window), false);
});
