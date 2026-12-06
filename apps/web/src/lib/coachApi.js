async function coachRequest(path, options = {}) {
  const response = await fetch(`/api/coach${path}`, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message ?? "The StudyLoop coach could not complete that request.");
  return payload;
}

export const getCoachStatus = () => coachRequest("/status");
export const parseTimetableWithAI = (body) => coachRequest("/parse-timetable", { method: "POST", body: JSON.stringify(body) });
export const askCoach = (body) => coachRequest("/chat", { method: "POST", body: JSON.stringify(body) });
export const clearCoachConversation = () => coachRequest("/chat/clear", { method: "POST" });
export const generateCoachPlan = (body) => coachRequest("/plan", { method: "POST", body: JSON.stringify(body) });
