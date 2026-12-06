import { getAccountBackup, saveAutomaticAccountBackup } from "./accountApi.js";
import { getStudyDataSnapshot } from "./studyData.js";
import { replaceStudyData } from "../state/appSlice.js";

const metadataPrefix = "studyloop.account-sync.";
const statusPrefix = "studyloop.account-sync-status.";
const accountIdPattern = /^[a-f\d]{24}$/i;

function metadataKey(accountId) { return `${metadataPrefix}${accountId}`; }

export function getAccountSyncMetadata(accountId) {
  if (!accountIdPattern.test(accountId ?? "")) return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(metadataKey(accountId)) ?? "null");
    return value?.enabled === true ? value : null;
  } catch {
    return null;
  }
}

export function setAccountSyncMetadata(accountId, value) {
  if (!accountIdPattern.test(accountId ?? "")) return;
  try { window.localStorage.setItem(metadataKey(accountId), JSON.stringify({ enabled: true, ...value })); } catch { /* Local study data still works without sync metadata. */ }
}

export function clearAccountSyncMetadata(accountId) {
  if (!accountIdPattern.test(accountId ?? "")) return;
  try {
    window.localStorage.removeItem(metadataKey(accountId));
    window.localStorage.removeItem(`${statusPrefix}${accountId}`);
  } catch { /* Local study data still works without sync metadata. */ }
}

export async function hashStudyData(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
    return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (const byte of bytes) {
    first = Math.imul(first ^ byte, 0x01000193) >>> 0;
    second = Math.imul(second ^ byte, 0x85ebca6b) >>> 0;
  }
  return `${first.toString(16).padStart(8, "0")}${second.toString(16).padStart(8, "0")}`;
}

export async function primeAccountSyncMetadata(accountId, updatedAt, data) {
  setAccountSyncMetadata(accountId, {
    updatedAt,
    snapshotHash: await hashStudyData(data),
    status: "synced",
    message: "",
  });
}

function publishStatus(accountId, status, message = "") {
  try {
    window.localStorage.setItem(`${statusPrefix}${accountId}`, JSON.stringify({ status, message, at: Date.now() }));
    window.dispatchEvent(new CustomEvent("studyloop:sync-status", { detail: { accountId, status, message } }));
  } catch { /* Sync status is informative; it must not interrupt local study. */ }
}

export function getAccountSyncStatus(accountId) {
  if (!accountIdPattern.test(accountId ?? "")) return null;
  try { return JSON.parse(window.localStorage.getItem(`${statusPrefix}${accountId}`) ?? "null"); }
  catch { return null; }
}

export function createAccountStudySyncRuntime({ getState, dispatch }) {
  let pushTimer;
  let pollTimer;
  let inFlight = false;
  let pushQueued = false;

  const ownerId = () => {
    try { return window.localStorage.getItem("studyloop.active-owner") || "guest"; }
    catch { return "guest"; }
  };

  async function pushLocalSnapshot() {
    if (inFlight) { pushQueued = true; return; }
    const accountId = ownerId();
    let metadata = getAccountSyncMetadata(accountId);
    if (!metadata || metadata.status === "conflict") return;
    inFlight = true;
    try {
      const snapshot = getStudyDataSnapshot(getState().app);
      const snapshotHash = await hashStudyData(snapshot);
      if (snapshotHash === metadata.snapshotHash) return;
      const result = await saveAutomaticAccountBackup(snapshot, metadata.updatedAt);
      metadata = { ...metadata, updatedAt: result.updatedAt, snapshotHash, status: "synced", message: "" };
      setAccountSyncMetadata(accountId, metadata);
      publishStatus(accountId, "synced");
      pushQueued = true;
    } catch (error) {
      if (error.code === "STUDY_DATA_CHANGED") {
        metadata = { ...metadata, status: "conflict", message: "Study data changed on another device. Choose which copy to keep in Account details." };
        setAccountSyncMetadata(accountId, metadata);
        publishStatus(accountId, "conflict", metadata.message);
      } else if (error.code === "SYNC_DISABLED") {
        clearAccountSyncMetadata(accountId);
        publishStatus(accountId, "disabled", "Automatic sync is turned off for this account.");
      } else {
        metadata = { ...metadata, status: "error", message: "Automatic sync could not reach the account service. Your device copy is safe; it will retry." };
        setAccountSyncMetadata(accountId, metadata);
        publishStatus(accountId, "error", metadata.message);
      }
    } finally {
      inFlight = false;
      if (pushQueued) {
        pushQueued = false;
        schedulePush(300);
      }
    }
  }

  function schedulePush(delay = 1_200) {
    if (!getAccountSyncMetadata(ownerId())) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { void pushLocalSnapshot(); }, delay);
  }

  async function pullRemoteIfSafe() {
    if (inFlight) return;
    const accountId = ownerId();
    let metadata = getAccountSyncMetadata(accountId);
    if (!metadata || metadata.status === "conflict") return;
    inFlight = true;
    try {
      const result = await getAccountBackup();
      const backup = result.backup;
      if (!backup || !backup.syncEnabled) {
        clearAccountSyncMetadata(accountId);
        publishStatus(accountId, "disabled", "Automatic sync is turned off for this account.");
        return;
      }
      if (backup.updatedAt === metadata.updatedAt) {
        if (metadata.status === "error") {
          const currentHash = await hashStudyData(getStudyDataSnapshot(getState().app));
          if (currentHash !== metadata.snapshotHash) pushQueued = true;
          else {
            metadata = { ...metadata, status: "synced", message: "" };
            setAccountSyncMetadata(accountId, metadata);
            publishStatus(accountId, "synced");
          }
        }
        return;
      }
      const localSnapshot = getStudyDataSnapshot(getState().app);
      const localHash = await hashStudyData(localSnapshot);
      const remoteHash = await hashStudyData(backup.data);
      // A save may reach the server while its response is lost. If the remote
      // snapshot already matches this device, adopt its revision instead of
      // treating our own successful write as a cross-device conflict.
      if (remoteHash === localHash) {
        metadata = { ...metadata, updatedAt: backup.updatedAt, snapshotHash: localHash, status: "synced", message: "" };
        setAccountSyncMetadata(accountId, metadata);
        publishStatus(accountId, "synced");
        return;
      }
      if (localHash !== metadata.snapshotHash) {
        metadata = { ...metadata, status: "conflict", message: "This device and another device both changed study data. Choose which copy to keep in Account details." };
        setAccountSyncMetadata(accountId, metadata);
        publishStatus(accountId, "conflict", metadata.message);
        return;
      }
      dispatch(replaceStudyData(backup.data));
      const normalizedSnapshot = getStudyDataSnapshot(getState().app);
      metadata = { ...metadata, updatedAt: backup.updatedAt, snapshotHash: await hashStudyData(normalizedSnapshot), status: "synced", message: "" };
      setAccountSyncMetadata(accountId, metadata);
      publishStatus(accountId, "synced");
    } catch (error) {
      metadata = { ...metadata, status: "error", message: error.code === "AUTH_REQUIRED" ? "Sign in again to resume account sync." : "Automatic sync could not reach the account service. Your device copy is safe; it will retry." };
      setAccountSyncMetadata(accountId, metadata);
      publishStatus(accountId, "error", metadata.message);
    } finally {
      inFlight = false;
      if (pushQueued) {
        pushQueued = false;
        schedulePush(300);
      }
    }
  }

  function onStateChanged() { schedulePush(); }

  function reconcile() {
    const reconciliation = getAccountSyncMetadata(ownerId()) ? pullRemoteIfSafe() : Promise.resolve();
    if (!pollTimer) pollTimer = setInterval(() => { void pullRemoteIfSafe(); }, 60_000);
    return reconciliation;
  }

  function stop() {
    clearTimeout(pushTimer);
    clearInterval(pollTimer);
    pushTimer = undefined;
    pollTimer = undefined;
  }

  return { onStateChanged, reconcile, stop };
}
