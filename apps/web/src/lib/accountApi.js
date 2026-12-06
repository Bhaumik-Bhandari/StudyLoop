async function accountRequest(path, options = {}) {
  const response = await fetch(`/api/account${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(payload?.error?.message ?? "The local account service could not complete that request."), { code: payload?.error?.code });
  return payload;
}

export const getAccount = () => accountRequest("/me");
export const getAccountSessionSummary = () => accountRequest("/me/sessions");
export const revokeOtherAccountSessions = () => accountRequest("/me/sessions/revoke-others", { method: "POST" });
export const getAccountServiceStatus = () => accountRequest("/status");
export const updateAccountProfile = (data) => accountRequest("/me/profile", { method: "PATCH", body: JSON.stringify(data) });
export const getAccountExport = () => accountRequest("/me/export");
export const registerAccount = (data) => accountRequest("/register", { method: "POST", body: JSON.stringify(data) });
export const loginAccount = (data) => accountRequest("/login", { method: "POST", body: JSON.stringify(data) });
export const verifyAccountEmail = (token) => accountRequest("/verify-email", { method: "POST", body: JSON.stringify({ token }) });
export const resendVerificationEmail = (email) => accountRequest("/verification/resend", { method: "POST", body: JSON.stringify({ email }) });
export const requestPasswordReset = (email) => accountRequest("/password/reset/request", { method: "POST", body: JSON.stringify({ email }) });
export const resetAccountPassword = (data) => accountRequest("/password/reset/confirm", { method: "POST", body: JSON.stringify(data) });
export const logoutAccount = () => accountRequest("/logout", { method: "POST" });
export const getAccountBackup = () => accountRequest("/data");
export const saveAccountBackup = (data, expectedUpdatedAt, { enableSync = false } = {}) => accountRequest("/data", { method: "PUT", body: JSON.stringify({ data, expectedUpdatedAt, enableSync }) });
export const saveAutomaticAccountBackup = (data, expectedUpdatedAt) => accountRequest("/data/auto-sync", { method: "PUT", body: JSON.stringify({ data, expectedUpdatedAt }) });
export const setAccountSyncEnabled = (enabled) => accountRequest("/data/sync", { method: "PATCH", body: JSON.stringify({ enabled }) });
export const deleteAccount = () => accountRequest("/me", { method: "DELETE" });
