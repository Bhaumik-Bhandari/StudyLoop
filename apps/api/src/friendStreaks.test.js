import test from "node:test";
import assert from "node:assert/strict";
import { addDays, dateKeyForZone, streakFrom } from "./friendStreaks.js";

test("friend streak day uses the group's timezone across midnight", () => {
  assert.equal(dateKeyForZone(new Date("2026-12-05T18:29:00.000Z"), "Asia/Kolkata"), "2026-12-05");
  assert.equal(dateKeyForZone(new Date("2026-12-05T18:30:00.000Z"), "Asia/Kolkata"), "2026-12-06");
});

test("friend streak day follows local daylight-saving transitions", () => {
  assert.equal(dateKeyForZone(new Date("2026-03-08T07:30:00.000Z"), "America/Los_Angeles"), "2026-03-07");
  assert.equal(dateKeyForZone(new Date("2026-03-08T10:30:00.000Z"), "America/Los_Angeles"), "2026-03-08");
});

test("streak continues from yesterday and calendar arithmetic crosses year boundaries", () => {
  assert.equal(streakFrom(new Set(["2026-12-30", "2026-12-31"]), "2027-01-01"), 2);
  assert.equal(streakFrom(new Set(["2026-12-30"]), "2027-01-01"), 0);
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});
