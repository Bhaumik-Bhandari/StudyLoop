export const STUDYLOOP_EXTENSION_ID = "lklkpagihplllploffeoacmnomnlaief";
const EXTENSION_ID = import.meta.env.VITE_STUDYLOOP_EXTENSION_ID?.trim() || STUDYLOOP_EXTENSION_ID;

export const isExtensionConfigured = () => Boolean(EXTENSION_ID);

export function sendExtensionMessage(type, payload = {}) {
  if (!EXTENSION_ID || typeof window === "undefined" || !window.chrome?.runtime?.sendMessage) {
    return Promise.resolve({ connected: false, response: null });
  }

  return new Promise((resolve) => {
    try {
      window.chrome.runtime.sendMessage(EXTENSION_ID, { type, ...payload }, (response) => {
        const error = window.chrome.runtime.lastError;
        resolve({ connected: !error && response?.ok === true, response: response ?? null });
      });
    } catch {
      resolve({ connected: false, response: null });
    }
  });
}

export async function syncExtensionSession(session) {
  const status = await sendExtensionMessage("GET_STATUS");
  if (!status.connected) return status;

  const current = status.response?.activeSession;
  let result = status;
  const sessionNeedsSync = current?.sessionId !== session.id
    || current?.plannedMinutes !== session.plannedMinutes
    || current?.mode !== session.mode;
  if (sessionNeedsSync) {
    result = await sendExtensionMessage("START_SESSION", {
      session: {
        sessionId: session.id,
        startedAt: session.startedAt,
        plannedMinutes: session.plannedMinutes,
        mode: session.mode,
      },
    });
  }

  if (!result.connected) return result;
  const syncedSession = result.response?.activeSession ?? current;
  const isPaused = Boolean(syncedSession?.sessionId === session.id && syncedSession.pausedAt);
  if (session.pausedAt && !isPaused) {
    return sendExtensionMessage("PAUSE_SESSION", { sessionId: session.id });
  }
  if (!session.pausedAt && isPaused) {
    return sendExtensionMessage("RESUME_SESSION", { sessionId: session.id });
  }
  return result;
}
