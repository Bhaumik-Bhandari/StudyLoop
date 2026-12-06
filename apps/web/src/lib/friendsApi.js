async function friendsRequest(path, options = {}) {
  const response = await fetch(`/api/friends${path}`, {
    ...options,
    credentials: "include",
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(payload?.error?.message ?? "Friend streaks are unavailable right now."), { code: payload?.error?.code, status: response.status });
  return payload;
}

export const getMyFriendGroups = () => friendsRequest("/groups");
export const createFriendGroup = (group) => friendsRequest("/groups", { method: "POST", body: JSON.stringify(group) });
export const joinFriendGroup = (joinCode) => friendsRequest("/join", { method: "POST", body: JSON.stringify({ joinCode }) });
export const leaveFriendGroup = (groupId) => friendsRequest(`/groups/${encodeURIComponent(groupId)}/leave`, { method: "POST" });
