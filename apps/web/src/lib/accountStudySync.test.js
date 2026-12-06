import assert from "node:assert/strict";
import test from "node:test";
import { createAccountStudySyncRuntime, getAccountSyncMetadata, hashStudyData, setAccountSyncMetadata } from "./accountStudySync.js";
import { getStudyDataSnapshot } from "./studyData.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test("sync reconciliation adopts its own saved revision after a lost write response", async () => {
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const previousCustomEvent = globalThis.CustomEvent;
  const accountId = "0123456789abcdef01234567";
  const updatedAt = "2026-12-06T08:00:00.000Z";
  const app = {
    profile: {}, subjects: [], tasks: [], generalTasks: [], sessions: [], marks: [], timetable: [],
    timetablePeriod: {}, scheduleConstraints: {}, attendanceSettings: {}, attendanceRequirements: [],
    attendanceAnchors: [], attendanceRecords: [], calendarEvents: [], dayCheckIns: [], activeSession: null,
    selection: {}, preferences: {},
  };
  const snapshot = getStudyDataSnapshot(app);
  const storage = new MemoryStorage();
  storage.setItem("studyloop.active-owner", accountId);
  const statusEvents = [];
  globalThis.window = {
    localStorage: storage,
    dispatchEvent(event) { statusEvents.push(event); },
  };
  globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init.detail; } };
  globalThis.fetch = async () => ({
    status: 200,
    ok: true,
    async json() { return { backup: { schemaVersion: 5, data: snapshot, syncEnabled: true, updatedAt } }; },
  });

  try {
    setAccountSyncMetadata(accountId, {
      updatedAt: "2026-12-06T07:59:00.000Z",
      snapshotHash: await hashStudyData(snapshot),
      status: "error",
      message: "Temporary network failure",
    });
    const runtime = createAccountStudySyncRuntime({ getState: () => ({ app }), dispatch: () => assert.fail("Matching remote data should not replace local state") });
    await runtime.reconcile();
    runtime.stop();

    assert.equal(getAccountSyncMetadata(accountId).updatedAt, updatedAt, JSON.stringify({ metadata: getAccountSyncMetadata(accountId), events: statusEvents }));
    assert.equal(getAccountSyncMetadata(accountId).status, "synced");
    assert.ok(statusEvents.some((event) => event.type === "studyloop:sync-status" && event.detail.status === "synced"));
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = previousFetch;
    if (previousCustomEvent === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = previousCustomEvent;
  }
});
