import { configureStore } from "@reduxjs/toolkit";
import { createAccountStudySyncRuntime } from "./lib/accountStudySync.js";
import appReducer from "./state/appSlice.js";

export const store = configureStore({ reducer: { app: appReducer } });
const accountSyncRuntime = createAccountStudySyncRuntime({ getState: () => store.getState(), dispatch: store.dispatch });

store.subscribe(() => {
  try {
    const owner = window.localStorage.getItem("studyloop.active-owner") || "guest";
    const serialized = JSON.stringify(store.getState().app);
    window.localStorage.setItem(`studyloop.data.${owner}`, serialized);
    if (owner === "guest") window.localStorage.setItem("studyloop.demo-state", serialized);
  } catch {
    // The prototype remains usable when browser storage is disabled.
  }
  accountSyncRuntime.onStateChanged();
});

window.addEventListener("studyloop:account-ready", () => accountSyncRuntime.reconcile());
window.addEventListener("online", () => accountSyncRuntime.reconcile());
try {
  if ((window.localStorage.getItem("studyloop.active-owner") || "guest") !== "guest") {
    window.setTimeout(() => accountSyncRuntime.reconcile(), 0);
  }
} catch {
  // Sync remains opt-in and disabled when browser storage is unavailable.
}

export function switchLocalDataOwner(ownerId) {
  const nextOwner = typeof ownerId === "string" && /^[a-f\d]{24}$/i.test(ownerId) ? ownerId : "guest";
  try {
    const currentOwner = window.localStorage.getItem("studyloop.active-owner") || "guest";
    window.localStorage.setItem(`studyloop.data.${currentOwner}`, JSON.stringify(store.getState().app));
    if (currentOwner === "guest") window.localStorage.setItem("studyloop.demo-state", JSON.stringify(store.getState().app));
    window.localStorage.setItem("studyloop.active-owner", nextOwner);
  } catch {
    // Account switching remains available if local storage is unavailable.
  }
}
