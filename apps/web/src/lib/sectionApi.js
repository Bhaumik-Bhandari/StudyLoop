async function sectionRequest(path, options = {}) {
  const response = await fetch(`/api/sections${path}`, {
    ...options,
    credentials: "include",
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message ?? "Section sharing is unavailable right now.");
  return payload;
}

export const getMySection = () => sectionRequest("/mine");
export const createSection = (data) => sectionRequest("/", { method: "POST", body: JSON.stringify(data) });
export const joinSection = (joinCode) => sectionRequest("/join", { method: "POST", body: JSON.stringify({ joinCode }) });
export const getSectionTimetable = (id) => sectionRequest(`/${encodeURIComponent(id)}/timetable`);
export const saveSectionTimetable = (id, slots) => sectionRequest(`/${encodeURIComponent(id)}/timetable`, { method: "PUT", body: JSON.stringify({ slots }) });
