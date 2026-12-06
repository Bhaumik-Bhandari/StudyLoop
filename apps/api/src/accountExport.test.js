import test from "node:test";
import assert from "node:assert/strict";
import { buildAccountExport } from "./accountExport.js";
import { planSectionCleanup } from "./sectionLifecycle.js";

const id = (value) => ({ toString: () => value });

test("account export includes only the user's own backup and section metadata", () => {
  const payload = buildAccountExport({
    exportedAt: new Date("2026-12-02T00:00:00.000Z"),
    user: { _id: id("user-a"), email: "student@example.test", createdAt: new Date("2026-01-01T00:00:00Z"), storageConsentAt: new Date("2026-01-02T00:00:00Z"), storageConsentVersion: "storage-1" },
    backup: { schemaVersion: 3, updatedAt: new Date("2026-02-01T00:00:00Z"), data: { schemaVersion: 3, marks: [{ score: 8 }] } },
    sections: [{ _id: id("section-a"), college: "College", branch: "CSE", semester: "4", name: "A", joinCode: "ABCDEFGHJK", memberIds: [id("user-a"), id("user-b")], createdBy: id("user-a") }],
  });
  assert.equal(payload.account.email, "student@example.test");
  assert.equal(payload.serverBackup.data.marks[0].score, 8);
  assert.equal(payload.sections[0].createdByMe, true);
  assert.equal(payload.sections[0].memberCount, 2);
  assert.equal("memberIds" in payload.sections[0], false);
  assert.equal("passwordHash" in payload.account, false);
});

test("account deletion removes the member, transfers owner and rotates code", () => {
  const plan = planSectionCleanup({ createdBy: "user-a", memberIds: ["user-a", "user-b", "user-c"] }, "user-a", "LMNPQRSTUV");
  assert.equal(plan.action, "transfer");
  assert.deepEqual(plan.memberIds, ["user-b", "user-c"]);
  assert.equal(plan.createdBy, "user-b");
  assert.equal(plan.joinCode, "LMNPQRSTUV");
});

test("account deletion removes an empty section and leaves another member's section intact", () => {
  assert.deepEqual(planSectionCleanup({ createdBy: "user-a", memberIds: ["user-a"] }, "user-a"), { action: "delete" });
  assert.deepEqual(planSectionCleanup({ createdBy: "user-b", memberIds: ["user-b"] }, "user-a"), { action: "unchanged" });
});

test("join code alphabet uses every byte without modulo bias", async () => {
  const { createJoinCode } = await import("./sectionRules.js");
  const values = Uint8Array.from([248, 255, ...Array(10).fill(0)]);
  assert.equal(createJoinCode(values), "29AAAAAAAA");
});
