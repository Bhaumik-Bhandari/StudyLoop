const STORAGE_KEY = "studyloop-focus-state";
const PLANNED_END_ALARM = "studyloop-planned-session-end";
const REDIRECT_PATH = "/blocked.html";
import { isAllowedWebSender, isValidExternalMessage, isValidInternalMessage } from "./messageRules.js";

const DEFAULT_STATE = {
  settings: {
    blockedSites: ["instagram.com", "tiktok.com", "reddit.com", "x.com", "facebook.com", "twitch.tv"],
    allowedSites: ["docs.google.com", "scholar.google.com", "wikipedia.org", "moodle.org"],
    allowOnlyMode: false,
  },
  activeSession: null,
};

function normalizeDomains(values) {
  if (!Array.isArray(values)) return [];
  const result = new Set();
  for (const value of values.slice(0, 100)) {
    if (typeof value !== "string" || value.length > 260) continue;
    const candidate = value.trim().toLowerCase();
    if (!candidate) continue;
    try {
      const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
      const hostname = url.hostname.replace(/^www\./, "").replace(/\.$/, "");
      if (!hostname || hostname.includes("/") || hostname.includes(" ")) continue;
      result.add(hostname);
    } catch {
      // Ignore malformed entries so one typo cannot break the whole list.
    }
  }
  return [...result];
}

function normalizeSettings(settings = {}) {
  return {
    blockedSites: normalizeDomains(settings.blockedSites ?? DEFAULT_STATE.settings.blockedSites),
    allowedSites: normalizeDomains(settings.allowedSites ?? DEFAULT_STATE.settings.allowedSites),
    allowOnlyMode: settings.allowOnlyMode === true,
  };
}

function hostPermissionPattern(domain) {
  const isIpOrLocal = domain === "localhost" || domain.includes(":") || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(domain);
  return `*://${isIpOrLocal ? domain : `*.${domain}`}/*`;
}

async function readState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const saved = stored[STORAGE_KEY];
  if (!saved || typeof saved !== "object") return structuredClone(DEFAULT_STATE);
  return {
    settings: normalizeSettings(saved.settings),
    activeSession: saved.activeSession && typeof saved.activeSession === "object" ? saved.activeSession : null,
  };
}

async function writeState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

function redirectRule(id, priority, condition) {
  return {
    id,
    priority,
    action: { type: "redirect", redirect: { extensionPath: REDIRECT_PATH } },
    condition: { ...condition, resourceTypes: ["main_frame"] },
  };
}

function makeRules(state) {
  if (!state.activeSession || state.activeSession.pausedAt) return [];
  const { settings } = state;
  if (settings.allowOnlyMode && settings.allowedSites.length === 0) return [];
  const localDevelopmentDomains = ["localhost", "127.0.0.1"];
  if (settings.allowOnlyMode) {
    const rule = redirectRule(1, 1, {
      urlFilter: "|http",
      excludedRequestDomains: localDevelopmentDomains,
    });
    const allows = settings.allowedSites.map((domain, index) => ({
      id: 1000 + index,
      priority: 2,
      action: { type: "allow" },
      condition: { requestDomains: [domain], resourceTypes: ["main_frame"] },
    }));
    return [rule, ...allows];
  }

  return settings.blockedSites.map((domain, index) => redirectRule(1000 + index, 1, { requestDomains: [domain] }));
}

async function syncBlockingRules(state) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((rule) => rule.id),
    addRules: makeRules(state),
  });
}

async function ensureSessionAlarm(session) {
  if (!session || session.pausedAt) {
    await chrome.alarms.clear(PLANNED_END_ALARM);
    return;
  }
  if (session.plannedEndReached) return;
  const when = Number(session.startedAt) + Number(session.plannedMinutes) * 60_000 + Number(session.pausedTotalMs ?? 0);
  const existing = await chrome.alarms.get(PLANNED_END_ALARM);
  if (!existing || Math.abs(existing.scheduledTime - when) > 1000) {
    await chrome.alarms.clear(PLANNED_END_ALARM);
    await chrome.alarms.create(PLANNED_END_ALARM, { when: Math.max(Date.now() + 30_000, when) });
  }
}

async function getStatus() {
  const state = await readState();
  const requiredOrigins = state.settings.allowOnlyMode
    ? ["*://*/*"]
    : state.settings.blockedSites.map(hostPermissionPattern);
  const permissionsGranted = requiredOrigins.length === 0 || await chrome.permissions.contains({ origins: requiredOrigins });
  return {
    ok: true,
    permissionsGranted,
    activeSession: state.activeSession ? {
      sessionId: state.activeSession.sessionId,
      startedAt: state.activeSession.startedAt,
      plannedMinutes: state.activeSession.plannedMinutes,
      mode: state.activeSession.mode ?? "screen",
      pausedAt: state.activeSession.pausedAt ?? null,
      plannedEndReached: state.activeSession.plannedEndReached === true,
      blockingActive: !state.activeSession.pausedAt && permissionsGranted && (state.settings.allowOnlyMode ? state.settings.allowedSites.length > 0 : state.settings.blockedSites.length > 0),
    } : null,
    settings: state.settings,
  };
}

async function startSession(payload) {
  if (typeof payload?.sessionId !== "string" || payload.sessionId.length > 120) return { ok: false, error: "Invalid session." };
  const plannedMinutes = Number(payload.plannedMinutes);
  const startedAt = Number(payload.startedAt);
  if (!Number.isInteger(plannedMinutes) || plannedMinutes < 5 || plannedMinutes > 240 || !Number.isFinite(startedAt)) {
    return { ok: false, error: "Invalid session timing." };
  }
  const state = await readState();
  if (state.activeSession?.sessionId === payload.sessionId) {
    state.activeSession.plannedMinutes = plannedMinutes;
    state.activeSession.mode = payload.mode === "paper" ? "paper" : "screen";
    state.activeSession.startedAt = startedAt;
    state.activeSession.plannedEndReached = false;
  } else {
    state.activeSession = { sessionId: payload.sessionId, startedAt, plannedMinutes, mode: payload.mode === "paper" ? "paper" : "screen", pausedAt: null, pausedTotalMs: 0, plannedEndReached: false };
  }
  await writeState(state);
  await syncBlockingRules(state);
  await ensureSessionAlarm(state.activeSession);
  return getStatus();
}

async function endSession(sessionId) {
  const state = await readState();
  if (sessionId && state.activeSession && state.activeSession.sessionId !== sessionId) return { ok: false, error: "A different session is active." };
  state.activeSession = null;
  await writeState(state);
  await chrome.alarms.clear(PLANNED_END_ALARM);
  await syncBlockingRules(state);
  return getStatus();
}

async function saveSettings(input) {
  const state = await readState();
  state.settings = normalizeSettings(input);
  await syncBlockingRules(state);
  await writeState(state);
  return getStatus();
}

async function clearUserData() {
  const state = structuredClone(DEFAULT_STATE);
  await writeState(state);
  await chrome.alarms.clear(PLANNED_END_ALARM);
  await syncBlockingRules(state);
  const permissions = await chrome.permissions.getAll();
  if (permissions.origins?.length) await chrome.permissions.remove({ origins: permissions.origins });
  return getStatus();
}

async function updateSessionPause(sessionId, paused) {
  const state = await readState();
  const session = state.activeSession;
  if (!session || session.sessionId !== sessionId) return { ok: false, error: "Session is not active in the extension." };
  if (paused && !session.pausedAt) session.pausedAt = Date.now();
  if (!paused && session.pausedAt) {
    session.pausedTotalMs = Number(session.pausedTotalMs ?? 0) + Date.now() - session.pausedAt;
    session.pausedAt = null;
  }
  await writeState(state);
  await syncBlockingRules(state);
  await ensureSessionAlarm(session);
  return getStatus();
}

function replyWith(promise, sendResponse) {
  promise.then(sendResponse).catch(() => sendResponse({ ok: false, error: "The focus extension could not update site blocking." }));
  return true;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isValidInternalMessage(message)) return false;
  if (message.type === "GET_STATE") return replyWith(getStatus(), sendResponse);
  if (message.type === "SAVE_SETTINGS") return replyWith(saveSettings(message.settings), sendResponse);
  if (message.type === "END_SESSION") return replyWith(endSession(message.sessionId), sendResponse);
  return false;
});

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!isAllowedWebSender(sender) || !isValidExternalMessage(message)) return false;
  if (message.type === "GET_STATUS") return replyWith(getStatus(), sendResponse);
  if (message.type === "CLEAR_USER_DATA") return replyWith(clearUserData(), sendResponse);
  if (message.type === "START_SESSION") return replyWith(startSession(message.session), sendResponse);
  if (message.type === "END_SESSION") return replyWith(endSession(message.sessionId), sendResponse);
  if (message.type === "PAUSE_SESSION") return replyWith(updateSessionPause(message.sessionId, true), sendResponse);
  if (message.type === "RESUME_SESSION") return replyWith(updateSessionPause(message.sessionId, false), sendResponse);
  return false;
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== PLANNED_END_ALARM) return;
  const state = await readState();
  if (!state.activeSession) return;
  state.activeSession.plannedEndReached = true;
  await writeState(state);
});

chrome.runtime.onInstalled.addListener(async () => {
  const state = await readState();
  await writeState(state);
  await syncBlockingRules(state);
  await ensureSessionAlarm(state.activeSession);
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await readState();
  await syncBlockingRules(state);
  await ensureSessionAlarm(state.activeSession);
});
