import test from "node:test";
import assert from "node:assert/strict";
import { createSectionSchema, joinSectionSchema, sectionTimetableSchema } from "../../../packages/shared/src/index.js";
import { createJoinCode } from "./sectionRules.js";

test("section details require bounded, non-empty college metadata", () => {
  assert.equal(createSectionSchema.safeParse({ college: "College", branch: "CSE", semester: "4", name: "A" }).success, true);
  assert.equal(createSectionSchema.safeParse({ college: "", branch: "CSE", semester: "4", name: "A" }).success, false);
  assert.equal(createSectionSchema.safeParse({ college: "College", branch: "CSE", semester: "4", name: "A", createdBy: "attacker" }).success, false);
});

test("join codes normalize case and reject ambiguous or malformed codes", () => {
  assert.equal(joinSectionSchema.parse({ joinCode: "abcdefghjk" }).joinCode, "ABCDEFGHJK");
  assert.equal(joinSectionSchema.safeParse({ joinCode: "ABC01ABCDE" }).success, false);
  assert.equal(createJoinCode(Uint8Array.from({ length: 10 }, (_, index) => index)).length, 10);
  assert.equal(createJoinCode(Uint8Array.from({ length: 10 }, (_, index) => index)).includes("0"), false);
});

test("shared timetable validates times and caps section slots", () => {
  const slot = { subjectName: "DBMS", dayOfWeek: 1, startTime: "09:00", endTime: "10:00", type: "lecture", room: "204" };
  assert.equal(sectionTimetableSchema.safeParse({ slots: [slot] }).success, true);
  assert.equal(sectionTimetableSchema.safeParse({ slots: [{ ...slot, endTime: "08:00" }] }).success, false);
  assert.equal(sectionTimetableSchema.safeParse({ slots: Array.from({ length: 301 }, () => slot) }).success, false);
});
