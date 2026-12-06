import test from "node:test";
import assert from "node:assert/strict";
import { playStudyChime } from "./notificationSound.js";

test("soft focus chime plays two low-volume notes and closes its audio context", async () => {
  const originalContext = globalThis.AudioContext;
  const originalWindow = globalThis.window;
  const tones = [];
  const gains = [];
  const context = {
    currentTime: 1,
    state: "running",
    destination: {},
    async resume() {},
    async close() { this.state = "closed"; },
    createOscillator() {
      const tone = {
        frequency: {},
        connect() {},
        start(time) { this.startedAt = time; },
        stop(time) { this.stoppedAt = time; },
      };
      tones.push(tone);
      return tone;
    },
    createGain() {
      const events = [];
      gains.push(events);
      return { gain: { setValueAtTime: (...args) => events.push(["set", ...args]), exponentialRampToValueAtTime: (...args) => events.push(["ramp", ...args]) }, connect() {} };
    },
  };
  globalThis.AudioContext = class { constructor() { return context; } };
  globalThis.window = { setTimeout: (callback) => { void callback(); return 1; } };
  try {
    assert.equal(await playStudyChime(), true);
    assert.deepEqual(tones.map((tone) => tone.frequency.value), [660, 880]);
    assert.equal(gains.length, 2);
    assert.equal(context.state, "closed");
  } finally {
    if (originalContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = originalContext;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test("focus chime fails quietly where Web Audio is unavailable", async () => {
  const originalContext = globalThis.AudioContext;
  const originalWebkitContext = globalThis.webkitAudioContext;
  try {
    delete globalThis.AudioContext;
    delete globalThis.webkitAudioContext;
    assert.equal(await playStudyChime(), false);
  } finally {
    if (originalContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = originalContext;
    if (originalWebkitContext === undefined) delete globalThis.webkitAudioContext;
    else globalThis.webkitAudioContext = originalWebkitContext;
  }
});
