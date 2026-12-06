import test from "node:test";
import assert from "node:assert/strict";
import { configureStore } from "@reduxjs/toolkit";

globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
const {
  default: appReducer,
  loadSavedStudyData,
  startSession,
  pauseSession,
  resumeSession,
  completePomodoroPhase,
  finishSession,
  updateSelection,
  setSessionNotificationsEnabled,
  setSessionSoundsEnabled,
} = await import("./appSlice.js");

test("loading the active owner after account-local deletion preserves the guest demo data", () => {
  const previousStorage = globalThis.window.localStorage;
  const values = new Map([
    ["studyloop.active-owner", "guest"],
    ["studyloop.data.guest", JSON.stringify({ profile: { fullName: "Guest demo" }, subjects: [{ id: "guest-subject", name: "Guest subject" }] })],
  ]);
  globalThis.window.localStorage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
  try {
    const store = configureStore({ reducer: { app: appReducer } });
    store.dispatch(loadSavedStudyData());
    assert.equal(store.getState().app.profile.fullName, "Guest demo");
    assert.equal(store.getState().app.subjects[0].id, "guest-subject");
  } finally {
    globalThis.window.localStorage = previousStorage;
  }
});

test("pausing and resuming preserves elapsed break time and break count", () => {
  const store = configureStore({ reducer: { app: appReducer } });
  const originalNow = Date.now;
  try {
    Date.now = () => 100_000;
    store.dispatch(updateSelection({ timerMode: "pomodoro", minutes: 50, pomodoroBreakMinutes: 5, pomodoroMaxBreaks: 2 }));
    store.dispatch(startSession());
    store.dispatch(completePomodoroPhase({ phase: "break", startedAt: 100_000, focusElapsedMs: 25_000 }));

    Date.now = () => 110_000;
    store.dispatch(pauseSession());
    let session = store.getState().app.activeSession;
    assert.equal(session.pomodoroPhaseElapsedMs, 10_000);
    assert.equal(session.pomodoroBreaksTaken, 1);

    Date.now = () => 115_000;
    store.dispatch(resumeSession());
    session = store.getState().app.activeSession;
    assert.equal(session.pomodoroPhaseStartedAt, 115_000);
    assert.equal(session.pomodoroPhaseElapsedMs, 10_000);
    assert.equal(session.pausedTotalMs, 5_000);

    Date.now = () => 125_000;
    store.dispatch(pauseSession());
    session = store.getState().app.activeSession;
    assert.equal(session.pomodoroPhaseElapsedMs, 20_000);
    assert.equal(session.pomodoroBreaksTaken, 1);

    store.dispatch(finishSession({ actualMinutes: 25, focusRating: 4 }));
    const saved = store.getState().app.sessions[0];
    assert.equal(saved.pomodoroBreaksTaken, 1);
    assert.equal(saved.pomodoroMaxBreaks, 2);
  } finally {
    Date.now = originalNow;
  }
});

test("session alert and sound choices are independent saved preferences", () => {
  const store = configureStore({ reducer: { app: appReducer } });
  store.dispatch(setSessionNotificationsEnabled(true));
  store.dispatch(setSessionSoundsEnabled(false));
  assert.equal(store.getState().app.preferences.sessionNotificationsEnabled, true);
  assert.equal(store.getState().app.preferences.sessionSoundsEnabled, false);

  store.dispatch(setSessionSoundsEnabled(true));
  store.dispatch(setSessionNotificationsEnabled(false));
  assert.equal(store.getState().app.preferences.sessionNotificationsEnabled, false);
  assert.equal(store.getState().app.preferences.sessionSoundsEnabled, true);
});
