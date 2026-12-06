import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedWebSender, isValidExternalMessage, isValidInternalMessage } from "./messageRules.js";

test("only the local StudyLoop dev web ports can send privileged extension messages", () => {
  assert.equal(isAllowedWebSender({ url: "http://127.0.0.1:5173/settings" }), true);
  assert.equal(isAllowedWebSender({ url: "http://localhost:5199/settings" }), true);
  assert.equal(isAllowedWebSender({ url: "http://localhost:5200/settings" }), false);
  assert.equal(isAllowedWebSender({ url: "https://localhost:5173/settings" }), false);
  assert.equal(isAllowedWebSender({ url: "http://studyloop.example/settings" }), false);
});

test("internal messages require known types and bounded settings", () => {
  assert.equal(isValidInternalMessage({ type: "GET_STATE" }), true);
  assert.equal(isValidInternalMessage({ type: "SAVE_SETTINGS", settings: { blockedSites: ["example.com"], allowedSites: [], allowOnlyMode: false } }), true);
  assert.equal(isValidInternalMessage({ type: "SAVE_SETTINGS", settings: { blockedSites: "*", allowedSites: [], allowOnlyMode: true } }), false);
  assert.equal(isValidInternalMessage({ type: "CLEAR_USER_DATA" }), false);
  assert.equal(isValidInternalMessage({ type: "GET_STATE", extra: true }), false);
});

test("external messages validate session timing and session IDs", () => {
  assert.equal(isValidExternalMessage({ type: "START_SESSION", session: { sessionId: "s-1", plannedMinutes: 25, startedAt: 1_800_000_000_000, mode: "screen" } }), true);
  assert.equal(isValidExternalMessage({ type: "START_SESSION", session: { sessionId: "s-1", plannedMinutes: 0, startedAt: 1_800_000_000_000 } }), false);
  assert.equal(isValidExternalMessage({ type: "PAUSE_SESSION", sessionId: "s-1" }), true);
  assert.equal(isValidExternalMessage({ type: "END_SESSION", sessionId: "" }), false);
});
