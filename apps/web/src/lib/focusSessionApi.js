async function focusSessionRequest(path, body) {
  const response = await fetch(`/api/focus-sessions${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(payload?.error?.message ?? "The verified focus session could not be saved."), { code: payload?.error?.code, status: response.status });
  return payload;
}

export const startVerifiedFocusSession = (session) => focusSessionRequest("/start", session);
export const pauseVerifiedFocusSession = (clientSessionId) => focusSessionRequest(`/${encodeURIComponent(clientSessionId)}/pause`, {});
export const resumeVerifiedFocusSession = (clientSessionId) => focusSessionRequest(`/${encodeURIComponent(clientSessionId)}/resume`, {});
export const endVerifiedFocusSession = (clientSessionId) => focusSessionRequest(`/${encodeURIComponent(clientSessionId)}/end`, {});
