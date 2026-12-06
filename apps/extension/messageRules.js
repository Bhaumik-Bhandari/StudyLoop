const MAX_DOMAIN_LIST = 100;

function isValidSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (Object.keys(value).some((key) => !["blockedSites", "allowedSites", "allowOnlyMode"].includes(key))) return false;
  if (typeof value.allowOnlyMode !== "boolean") return false;
  return [value.blockedSites, value.allowedSites].every((list) => Array.isArray(list)
    && list.length <= MAX_DOMAIN_LIST
    && list.every((domain) => typeof domain === "string" && domain.length <= 260));
}

function validSessionId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 120;
}

export function isAllowedWebSender(sender) {
  try {
    const url = new URL(sender?.url);
    const port = Number(url.port || 80);
    return url.protocol === "http:"
      && ["localhost", "127.0.0.1"].includes(url.hostname)
      && port >= 5173 && port <= 5199;
  } catch {
    return false;
  }
}

export function isValidInternalMessage(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return false;
  if (message.type === "GET_STATE") return Object.keys(message).length === 1;
  if (message.type === "SAVE_SETTINGS") return Object.keys(message).length === 2 && isValidSettings(message.settings);
  if (message.type === "END_SESSION") return Object.keys(message).length === 2 && (message.sessionId === undefined || validSessionId(message.sessionId));
  return false;
}

export function isValidExternalMessage(message) {
  if (!message || typeof message !== "object" || Array.isArray(message) || typeof message.type !== "string") return false;
  if (message.type === "GET_STATUS" || message.type === "CLEAR_USER_DATA") return Object.keys(message).length === 1;
  if (message.type === "START_SESSION") {
    const session = message.session;
    return Object.keys(message).length === 2
      && session && typeof session === "object" && !Array.isArray(session)
      && Object.keys(session).every((key) => ["sessionId", "plannedMinutes", "startedAt", "mode"].includes(key))
      && validSessionId(session.sessionId)
      && Number.isInteger(session.plannedMinutes) && session.plannedMinutes >= 5 && session.plannedMinutes <= 240
      && Number.isFinite(session.startedAt) && session.startedAt > 0
      && [undefined, "screen", "paper"].includes(session.mode);
  }
  if (["END_SESSION", "PAUSE_SESSION", "RESUME_SESSION"].includes(message.type)) {
    return Object.keys(message).length === 2 && validSessionId(message.sessionId);
  }
  return false;
}
