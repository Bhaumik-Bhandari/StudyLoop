import assert from "node:assert/strict";
import test from "node:test";
import { saveStudyBackupIfCurrent } from "./studyBackup.js";

function createBackupModel() {
  let row = null;
  return {
    get row() { return row; },
    async create(value) {
      if (row) throw Object.assign(new Error("duplicate account backup"), { code: 11000 });
      row = { ...value, syncEnabled: value.syncEnabled ?? false, updatedAt: new Date(1_000) };
      return { schemaVersion: row.schemaVersion, updatedAt: row.updatedAt };
    },
    findOneAndUpdate(filter, update) {
      const matches = row
        && String(row.userId) === String(filter.userId)
        && row.updatedAt.getTime() === filter.updatedAt.getTime()
        && (filter.syncEnabled === undefined || row.syncEnabled === filter.syncEnabled);
      if (!matches) return createQuery(null);
      row = { ...row, ...update.$set, updatedAt: new Date(row.updatedAt.getTime() + 1_000) };
      return createQuery({ schemaVersion: row.schemaVersion, updatedAt: row.updatedAt });
    },
    findOne(filter) {
      const matches = row && String(row.userId) === String(filter.userId);
      return createQuery(matches ? { schemaVersion: row.schemaVersion, syncEnabled: row.syncEnabled, updatedAt: row.updatedAt } : null);
    },
  };
}

function createQuery(value) {
  return {
    select() { return this; },
    lean() { return Promise.resolve(value); },
  };
}

test("account backup writes accept the expected revision and reject stale overwrites", async () => {
  const model = createBackupModel();
  const owner = "user-1";
  const firstData = { schemaVersion: 5, marker: "first" };
  const initial = await saveStudyBackupIfCurrent({ userId: owner, data: firstData, expectedUpdatedAt: null, model });
  assert.equal(initial.saved, true);

  const nextData = { schemaVersion: 5, marker: "second" };
  const updated = await saveStudyBackupIfCurrent({ userId: owner, data: nextData, expectedUpdatedAt: initial.backup.updatedAt.toISOString(), model });
  assert.equal(updated.saved, true);

  const stale = await saveStudyBackupIfCurrent({ userId: owner, data: firstData, expectedUpdatedAt: initial.backup.updatedAt.toISOString(), model });
  assert.equal(stale.saved, false);
  assert.equal(stale.current.updatedAt.getTime(), updated.backup.updatedAt.getTime());
  assert.deepEqual(model.row.data, nextData);
});

test("first account backup cannot overwrite one created by another device", async () => {
  const model = createBackupModel();
  const owner = "user-2";
  await saveStudyBackupIfCurrent({ userId: owner, data: { schemaVersion: 5, marker: "remote" }, expectedUpdatedAt: null, model });

  const conflict = await saveStudyBackupIfCurrent({ userId: owner, data: { schemaVersion: 5, marker: "local" }, expectedUpdatedAt: null, model });
  assert.equal(conflict.saved, false);
  assert.equal(model.row.data.marker, "remote");
});

test("automatic account sync only writes when the account has opted in", async () => {
  const model = createBackupModel();
  const owner = "user-3";
  const initial = await saveStudyBackupIfCurrent({
    userId: owner,
    data: { schemaVersion: 5, marker: "cloud" },
    expectedUpdatedAt: null,
    enableSync: true,
    model,
  });
  assert.equal(model.row.syncEnabled, true);

  const updated = await saveStudyBackupIfCurrent({
    userId: owner,
    data: { schemaVersion: 5, marker: "synced" },
    expectedUpdatedAt: initial.backup.updatedAt.toISOString(),
    requireSyncEnabled: true,
    model,
  });
  assert.equal(updated.saved, true);
  assert.equal(model.row.data.marker, "synced");

  model.row.syncEnabled = false;
  const disabled = await saveStudyBackupIfCurrent({
    userId: owner,
    data: { schemaVersion: 5, marker: "must not write" },
    expectedUpdatedAt: updated.backup.updatedAt.toISOString(),
    requireSyncEnabled: true,
    model,
  });
  assert.equal(disabled.saved, false);
  assert.equal(disabled.reason, "sync-disabled");
  assert.equal(model.row.data.marker, "synced");
});
