import { ArrowRight, Database, Download, LogIn, LogOut, RefreshCw, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { deleteAccount, getAccount, getAccountBackup, getAccountExport, getAccountServiceStatus, getAccountSessionSummary, loginAccount, logoutAccount, registerAccount, requestPasswordReset, resendVerificationEmail, resetAccountPassword, revokeOtherAccountSessions, saveAccountBackup, updateAccountProfile, verifyAccountEmail } from "../lib/accountApi.js";
import { setAccountSyncEnabled } from "../lib/accountApi.js";
import { clearAccountSyncMetadata, getAccountSyncMetadata, getAccountSyncStatus, primeAccountSyncMetadata } from "../lib/accountStudySync.js";
import { getStudyDataSnapshot } from "../lib/studyData.js";
import { loadSavedStudyData, replaceStudyData, toDateKey } from "../state/appSlice.js";
import { store, switchLocalDataOwner } from "../store.js";

const blankForm = { email: "", password: "" };

export default function AccountPage() {
  const location = useLocation();
  const dispatch = useDispatch();
  const appState = useSelector((state) => state.app);
  const [account, setAccount] = useState(null);
  const [accountServiceStatus, setAccountServiceStatus] = useState(null);
  const [sessionSummary, setSessionSummary] = useState(null);
  const [backup, setBackup] = useState(null);
  const [syncMetadata, setSyncMetadata] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState(blankForm);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [profileNameDraft, setProfileNameDraft] = useState("");
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState("");
  const [eraseThisBrowserData, setEraseThisBrowserData] = useState(false);
  const fromWelcome = Boolean(location.state?.fromWelcome);
  const isLocalAccountService = accountServiceStatus?.mode === "development";
  const storageUnavailable = error.toLowerCase().includes("account storage");

  const refreshBackup = async () => {
    const result = await getAccountBackup();
    setBackup(result.backup);
  };

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const serviceStatus = await getAccountServiceStatus();
        if (!mounted) return;
        setAccountServiceStatus(serviceStatus);
        if (!serviceStatus.enabled) return;
        if (serviceStatus.databaseReady === false) {
          setError("Account storage is unavailable. The database for this StudyLoop service is not connected.");
          return;
        }
        const result = await getAccount();
        if (!mounted) return;
        setAccount(result.user);
        setProfileNameDraft(result.user.displayName ?? "");
        setSyncMetadata(getAccountSyncMetadata(result.user.id));
        setSyncStatus(getAccountSyncStatus(result.user.id));
        const sessionResult = await getAccountSessionSummary();
        if (mounted) setSessionSummary(sessionResult);
        const currentOwner = localStorage.getItem("studyloop.active-owner") || "guest";
        if (currentOwner !== result.user.id) switchLocalDataOwner(result.user.id);
        const backupResult = await getAccountBackup();
        if (mounted) {
          setBackup(backupResult.backup);
          if (currentOwner !== result.user.id) {
            if (backupResult.backup?.data) dispatch(replaceStudyData(backupResult.backup.data));
            window.location.reload();
          } else {
            window.dispatchEvent(new Event("studyloop:account-ready"));
          }
        }
      } catch (requestError) {
        if (mounted && requestError.message !== "Sign in to continue.") setError(requestError.message);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!account?.id) return undefined;
    const onSyncStatus = (event) => {
      if (event.detail?.accountId !== account.id) return;
      setSyncMetadata(getAccountSyncMetadata(account.id));
      setSyncStatus(getAccountSyncStatus(account.id));
    };
    window.addEventListener("studyloop:sync-status", onSyncStatus);
    return () => window.removeEventListener("studyloop:sync-status", onSyncStatus);
  }, [account?.id]);

  useEffect(() => {
    const passwordToken = new URLSearchParams(location.search).get("resetPassword");
    if (passwordToken) {
      setResetToken(passwordToken);
      setMode("reset-confirm");
      setForm(blankForm);
      setConfirmPasswordDraft("");
      window.history.replaceState({}, "", location.pathname);
      return;
    }
    const token = new URLSearchParams(location.search).get("verifyEmail");
    if (!token) return;
    let mounted = true;
    void verifyAccountEmail(token).then(() => {
      if (!mounted) return;
      setMode("login");
      setNotice("Email verified. You can now sign in.");
      setPendingVerificationEmail("");
      window.history.replaceState({}, "", location.pathname);
    }).catch((verificationError) => {
      if (mounted) setError(verificationError.message);
    });
    return () => { mounted = false; };
  }, [location.pathname, location.search]);

  const localStudyData = () => getStudyDataSnapshot(appState);

  const submitAccount = async (event) => {
    event.preventDefault();
    if (mode === "reset-confirm" && form.password !== confirmPasswordDraft) {
      setError("The new passwords do not match. Check both fields and try again.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "reset-request") {
        const result = await requestPasswordReset(form.email);
        setNotice(result.message);
        setForm(blankForm);
        setMode("login");
        return;
      }
      if (mode === "reset-confirm") {
        await resetAccountPassword({ token: resetToken, password: form.password });
        setNotice("Your password was changed. Sign in with your new password.");
        setForm(blankForm);
        setResetToken("");
        setConfirmPasswordDraft("");
        setMode("login");
        return;
      }
      const payload = mode === "register"
        ? await registerAccount({ ...form, consentToServerStorage: accepted })
        : await loginAccount(form);
      if (payload.verificationRequired) {
        setPendingVerificationEmail(payload.email);
        setNotice(payload.emailSent
          ? `Verification link sent to ${payload.email}. It expires in 30 minutes.`
          : `The account was created, but the email service is not configured yet. Set up the server email settings, then request a new link for ${payload.email}.`);
        setForm(blankForm);
        setAccepted(false);
        return;
      }
      const previousOwner = localStorage.getItem("studyloop.active-owner") || "guest";
      if (previousOwner !== payload.user.id) {
        let browserDataToUpload = null;
        let uploadResult = null;
        let backupResult = await getAccountBackup();
        if (!backupResult.backup?.data && appState.consentAcceptedAt && window.confirm("This account has no saved study data yet. Upload this browser’s subjects, sessions, marks, timetable, and attendance to the account now? Choose Cancel to keep this browser’s data separate.")) {
          browserDataToUpload = localStudyData();
          try {
            uploadResult = await saveAccountBackup(browserDataToUpload, null);
          } catch (saveError) {
            if (saveError.code !== "STUDY_DATA_CHANGED") throw saveError;
            backupResult = await getAccountBackup();
            if (!backupResult.backup?.data) throw saveError;
            browserDataToUpload = null;
          }
        }
        switchLocalDataOwner(payload.user.id);
        if (backupResult.backup?.data) dispatch(replaceStudyData(backupResult.backup.data));
        else if (browserDataToUpload) dispatch(replaceStudyData(browserDataToUpload));
        setAccount(payload.user);
        setForm(blankForm);
        setAccepted(false);
        setBackup(backupResult.backup ? backupResult.backup : uploadResult ? { schemaVersion: uploadResult.schemaVersion, data: browserDataToUpload, updatedAt: uploadResult.updatedAt } : null);
        setNotice(backupResult.backup
          ? "Signed in. This account’s saved study data has been loaded on this browser."
          : browserDataToUpload
            ? "Signed in. This browser’s study data has been uploaded to the account."
            : "Signed in. This browser’s study data remains separate from the account. You can back it up later.");
        window.location.reload();
        return;
      }
      setAccount(payload.user);
      setProfileNameDraft(payload.user.displayName ?? "");
      setSyncMetadata(getAccountSyncMetadata(payload.user.id));
      setSyncStatus(getAccountSyncStatus(payload.user.id));
      setSessionSummary(await getAccountSessionSummary());
      setForm(blankForm);
      setAccepted(false);
      await refreshBackup();
      window.dispatchEvent(new Event("studyloop:account-ready"));
      setNotice(mode === "register" ? `${isLocalAccountService ? "Local account" : "Account"} created. Your study data has not been uploaded.` : "Signed in. Your study data has not been downloaded or changed.");
    } catch (requestError) {
      if (requestError.code === "EMAIL_NOT_VERIFIED") setPendingVerificationEmail(form.email);
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await resendVerificationEmail(pendingVerificationEmail || form.email);
      setNotice(result.message);
      if (form.email) setForm({ ...form, password: "" });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const backupLocalData = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = localStudyData();
      const result = await saveAccountBackup(data, backup?.updatedAt ?? null);
      setBackup({ schemaVersion: result.schemaVersion, updatedAt: result.updatedAt, data });
      setNotice("This browser’s study data was backed up to the StudyLoop server.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const chooseAccountSyncCopy = async (source) => {
    if (!account || !appState.consentAcceptedAt) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const latestResult = await getAccountBackup();
      const latest = latestResult.backup;
      if (source === "account") {
        if (!latest?.data) throw new Error("There is no saved account copy to load yet.");
        if (!latest.syncEnabled) await setAccountSyncEnabled(true);
        dispatch(replaceStudyData(latest.data));
        const normalized = getStudyDataSnapshot(store.getState().app);
        await primeAccountSyncMetadata(account.id, latest.updatedAt, normalized);
        setBackup({ ...latest, syncEnabled: true, data: normalized });
        setNotice("This device now uses the account copy and automatic sync is on.");
      } else {
        const data = localStudyData();
        const result = await saveAccountBackup(data, latest?.updatedAt ?? null, { enableSync: true });
        await primeAccountSyncMetadata(account.id, result.updatedAt, data);
        setBackup({ schemaVersion: result.schemaVersion, updatedAt: result.updatedAt, syncEnabled: true, data });
        setNotice("This browser’s study data is saved to the account and automatic sync is on.");
      }
      setSyncMetadata(getAccountSyncMetadata(account.id));
      setSyncStatus({ status: "synced", message: "" });
      window.dispatchEvent(new Event("studyloop:account-ready"));
    } catch (requestError) {
      setError(requestError.message);
      const latest = await getAccountBackup().catch(() => null);
      if (latest?.backup) setBackup(latest.backup);
    } finally {
      setBusy(false);
    }
  };

  const stopAccountSync = async () => {
    if (!account) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await setAccountSyncEnabled(false);
      clearAccountSyncMetadata(account.id);
      setSyncMetadata(null);
      setBackup((current) => current ? { ...current, syncEnabled: false } : current);
      setSyncStatus({ status: "disabled", message: "Automatic sync is off. Your account backup remains saved." });
      setNotice("Automatic sync is off. Your saved account copy and this browser’s data remain available.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const saveProfileName = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateAccountProfile({ displayName: profileNameDraft.trim() });
      setAccount(result.user);
      setNotice("Profile name saved. Friends see this name, not your email.");
      window.dispatchEvent(new Event("studyloop:account-updated"));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const exportAccountData = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const serverExport = await getAccountExport();
      const payload = {
        ...serverExport,
        browserData: {
          ...localStudyData(),
          coachMessages: appState.coachMessages,
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `studyloop-account-${toDateKey(new Date())}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Downloaded the server account data and this browser’s current study data.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = () => {
    if (!backup?.data || !window.confirm("Replace this browser’s study data with the saved account backup, including timetable, attendance records, portal baselines, and assessment dates? Current local records will be replaced.")) return;
    dispatch(replaceStudyData(backup.data));
    setNotice("The saved backup has been restored to this browser.");
    setError("");
  };

  const signOut = async () => {
    setBusy(true);
    setError("");
    try {
      await logoutAccount();
      switchLocalDataOwner("guest");
      setAccount(null);
      setBackup(null);
      setNotice("Signed out. The study data in this browser was left unchanged.");
      window.location.reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const signOutOtherDevices = async () => {
    if (!sessionSummary?.otherSessionCount || !window.confirm(`Sign out StudyLoop on ${sessionSummary.otherSessionCount} other device${sessionSummary.otherSessionCount === 1 ? "" : "s"}? This device will stay signed in.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await revokeOtherAccountSessions();
      setSessionSummary((current) => current ? { ...current, otherSessionCount: 0 } : current);
      setNotice(`${result.revokedCount} other sign-in${result.revokedCount === 1 ? " was" : "s were"} ended.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const eraseAccount = async () => {
    const localDataChoice = eraseThisBrowserData
      ? " This will also erase the study data for this account from this browser; other accounts and the guest demo stay untouched. Copies on your other devices must be removed there separately."
      : " Study data saved in this browser will remain here, but account sync will stop.";
    if (!window.confirm(`Permanently delete this ${isLocalAccountService ? "local " : ""}account, its server backup, and its section and friend-group memberships? Shared section ownership will transfer to another member, and the section invite will change.${localDataChoice}`)) return;
    setBusy(true);
    setError("");
    try {
      await deleteAccount();
      clearAccountSyncMetadata(account.id);
      let localCopyErased = false;
      if (eraseThisBrowserData) {
        try {
          window.localStorage.setItem("studyloop.active-owner", "guest");
          dispatch(loadSavedStudyData());
          window.localStorage.removeItem(`studyloop.data.${account.id}`);
          localCopyErased = true;
        } catch {
          // The server account is already deleted; preserve the in-memory local copy if browser storage is unavailable.
        }
      }
      setAccount(null);
      setBackup(null);
      setSyncMetadata(null);
      setSyncStatus({ status: "disabled", message: "Account sync is off because the account was deleted." });
      setEraseThisBrowserData(false);
      setNotice(localCopyErased
        ? "The account and its saved study data on this browser were deleted. Other devices were not changed."
        : eraseThisBrowserData
          ? "The account and server data were deleted, but browser storage blocked clearing this device’s saved copy. Clear it from Data settings when storage is available."
        : "The account and server data were deleted. This browser’s study data remains available locally.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="content-page account-page">
      <header className="content-intro">
        <p className="eyebrow">{account ? "ACCOUNT" : "WELCOME BACK"}</p>
        <h1>{account ? "Keep a backup under your control." : "Welcome back to StudyLoop."}</h1>
        {account
          ? <p>{isLocalAccountService ? "Accounts and backups go to the MongoDB configured for this local StudyLoop API." : "Accounts and backups go to the database configured for this StudyLoop service."} {syncMetadata?.enabled ? "Automatic study sync is on for this account." : "Browser study data stays on this device until you choose to back it up or turn on sync."}</p>
          : <p>{isLocalAccountService ? "Sign in or create a local development account." : "Sign in or create your StudyLoop account."} New to StudyLoop? <Link className="account-guide-link" to="/welcome">See how it works first.</Link></p>}
      </header>

      {loading ? <div className="empty-records"><p>Checking the account service…</p></div> : accountServiceStatus?.enabled === false ? <div className="account-unavailable"><ShieldCheck size={19} /><div><h2>Accounts are not enabled on this server</h2><p>The StudyLoop administrator must configure hosting, secure storage, email verification, and enable student accounts before sign-in is available.</p></div></div> : error && !account && !form.email && storageUnavailable ? <div className="account-unavailable"><Database size={19} /><div><h2>Account storage is unavailable</h2><p>{isLocalAccountService ? "Start MongoDB, wait a few seconds for the API to reconnect, then try again. The rest of the local StudyLoop prototype remains available." : "The StudyLoop administrator needs to restore the database connection before accounts can be used."}</p></div></div> : account ? <section className="account-panel">
        <div className="account-heading"><span className="account-icon"><UserRound size={18} /></span><div><p className="eyebrow ink-eyebrow">Signed in</p><h2>{account.displayName || account.email}</h2>{account.displayName && <small>{account.email}</small>}</div></div>
        <p className="account-consent"><ShieldCheck size={15} /> Server storage consent recorded {new Date(account.storageConsentAt).toLocaleDateString()}.</p>
        <section className="account-session-summary" aria-labelledby="account-sessions-title"><div><strong id="account-sessions-title">Signed-in devices</strong><span>{sessionSummary ? `This device signed in ${new Date(sessionSummary.currentSession.createdAt).toLocaleDateString()} · ${sessionSummary.otherSessionCount} other active ${sessionSummary.otherSessionCount === 1 ? "session" : "sessions"}` : "Checking your active sign-ins…"}</span></div><button className="quiet-action" type="button" disabled={busy || !sessionSummary?.otherSessionCount} onClick={() => void signOutOtherDevices()}>Sign out other devices</button></section>
        <form className="account-profile-name-form" onSubmit={(event) => void saveProfileName(event)}><label className="form-field"><span>Display name for friend groups</span><input required maxLength={40} value={profileNameDraft} onChange={(event) => setProfileNameDraft(event.target.value)} placeholder="How friends will see you" /></label><button className="secondary-action" type="submit" disabled={busy || !profileNameDraft.trim()}><UserRound size={15} />Save profile name</button><small>Your email stays private from group members.</small></form>
        <section className="account-sync-panel" aria-labelledby="account-sync-title">
          <div className="account-sync-heading"><span className="account-icon"><RefreshCw size={16} /></span><div><p className="eyebrow ink-eyebrow">YOUR STUDY DATA</p><h3 id="account-sync-title">Automatic account sync</h3></div></div>
          <p>When enabled, subjects, sessions, marks, tasks, timetable, attendance, and study preferences sync between devices signed in to this account. Sync is optional; your browser copy remains available.</p>
          {!appState.consentAcceptedAt && <p className="account-sync-status" role="status">Accept the study data notice in onboarding before enabling sync.</p>}
          {syncMetadata?.enabled ? <>
            <p className={`account-sync-status is-${syncStatus?.status ?? syncMetadata.status ?? "synced"}`} role="status">{syncStatus?.message || syncMetadata.message || (syncStatus?.status === "conflict" || syncMetadata.status === "conflict" ? "Both this device and the account copy changed. Choose which copy to keep." : syncStatus?.status === "error" || syncMetadata.status === "error" ? "Sync will retry when the account service is available. This device’s data is safe." : "Sync is on. Changes are saved automatically while this device is online.")}</p>
            {syncStatus?.status === "conflict" || syncMetadata.status === "conflict" ? <div className="account-sync-actions"><button className="secondary-action" type="button" disabled={busy || !appState.consentAcceptedAt || !backup?.data} onClick={() => void chooseAccountSyncCopy("account")}>Use account copy on this device</button><button className="primary-action" type="button" disabled={busy || !appState.consentAcceptedAt} onClick={() => void chooseAccountSyncCopy("local")}>Keep this device’s copy</button></div> : <button className="quiet-action account-sync-stop" type="button" disabled={busy} onClick={() => void stopAccountSync()}>Turn off automatic sync</button>}
          </> : <>
            <p className="account-sync-status">{backup?.data ? "Choose which saved copy should become the shared account copy." : "No account copy exists yet. Upload this browser’s study data once to start syncing."}</p>
            <div className="account-sync-actions">
              {backup?.data && <button className="secondary-action" type="button" disabled={busy || !appState.consentAcceptedAt} onClick={() => void chooseAccountSyncCopy("account")}>Use account copy on this device</button>}
              <button className="primary-action" type="button" disabled={busy || !appState.consentAcceptedAt} onClick={() => void chooseAccountSyncCopy("local")}>{backup?.data ? "Keep this device’s copy and sync" : "Upload this browser and turn on sync"}</button>
            </div>
          </>}
        </section>
        <div className="account-backup-status"><Database size={16} /><span>{backup ? `Backup saved ${new Date(backup.updatedAt).toLocaleString()}` : "No server backup yet"}</span></div>
        <p className="account-local-note">Restoring replaces this browser’s study data. Export includes this browser’s current data and the data stored on the StudyLoop server. Account deletion removes server data and sync; you can also erase this browser’s copy below.</p>
        <div className="account-actions">
          <button className="secondary-action" type="button" disabled={busy} onClick={exportAccountData}><Download size={15} />Export account data</button>
          <button className="primary-action" type="button" disabled={busy || !appState.consentAcceptedAt} onClick={backupLocalData}><Database size={16} />Back up this browser</button>
          <button className="secondary-action" type="button" disabled={busy || !backup || !appState.consentAcceptedAt} onClick={restoreBackup}><RefreshCw size={15} />Restore server backup</button>
        </div>
        {fromWelcome && <Link className="primary-action account-continue" to={appState.consentAcceptedAt ? "/" : "/onboarding"}>{appState.consentAcceptedAt ? "Go to your dashboard" : "Continue to setup"}<ArrowRight size={16} /></Link>}
        {!appState.consentAcceptedAt && <p className="account-local-note">Review and accept the local data notice before backing up or restoring study data.</p>}
        <label className="account-delete-local-choice"><input type="checkbox" checked={eraseThisBrowserData} onChange={(event) => setEraseThisBrowserData(event.target.checked)} /><span><strong>Also erase this browser’s study data for this account</strong><small>This only clears this device. Other accounts and the guest demo stay untouched; clear other devices separately.</small></span></label>
        <div className="account-footer-actions"><button className="quiet-action" type="button" disabled={busy} onClick={signOut}><LogOut size={15} />Sign out</button><button className="delete-action" type="button" disabled={busy} onClick={eraseAccount}><Trash2 size={15} />Delete account</button></div>
      </section> : <section className="editor-panel account-panel" aria-labelledby="account-form-title">
        <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">{mode === "register" ? `New ${isLocalAccountService ? "local " : ""}account` : mode.startsWith("reset-") ? "Account recovery" : "Account access"}</p><h2 id="account-form-title">{mode === "register" ? "Create an account" : mode === "reset-request" ? "Reset your password" : mode === "reset-confirm" ? "Choose a new password" : "Sign in"}</h2></div><LogIn size={19} aria-hidden="true" /></div>
        <form className="data-form account-form" onSubmit={submitAccount}>
          {mode !== "reset-confirm" && <label className="form-field"><span>Email</span><input type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>}
          {mode !== "reset-request" && <label className="form-field"><span>{mode === "reset-confirm" ? "New password" : "Password"}{(mode === "register" || mode === "reset-confirm") && <small> · at least 12 characters</small>}</span><input type="password" required minLength={mode === "register" || mode === "reset-confirm" ? 12 : 1} maxLength={128} autoComplete={mode === "register" || mode === "reset-confirm" ? "new-password" : "current-password"} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>}
          {mode === "reset-confirm" && <label className="form-field"><span>Confirm new password</span><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={confirmPasswordDraft} onChange={(event) => setConfirmPasswordDraft(event.target.value)} /></label>}
          {mode === "register" && <label className="account-consent-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>I agree that my email, a salted hash of my password, and any study data I choose to back up can be stored in the database configured for this StudyLoop service. A verification link will be sent to my email through the configured email service.</span></label>}
          <button className="primary-action" type="submit" disabled={busy || (mode === "register" && !accepted)}>{busy ? "Please wait…" : mode === "register" ? `Create ${isLocalAccountService ? "local " : ""}account` : mode === "reset-request" ? "Send reset link" : mode === "reset-confirm" ? "Save new password" : "Sign in"}</button>
        </form>
        <button className="account-mode-toggle" type="button" disabled={busy} onClick={() => { setMode(mode === "register" ? "login" : mode === "login" ? "register" : "login"); setError(""); setNotice(""); setAccepted(false); setResetToken(""); setConfirmPasswordDraft(""); setForm((current) => ({ ...current, password: "" })); }}>{mode === "register" ? `Already have ${isLocalAccountService ? "a local " : "an "}account? Sign in` : mode === "login" ? `Need ${isLocalAccountService ? "a local " : "an "}account? Create one` : "Back to sign in"}</button>
        {mode === "login" && <button className="account-forgot-password" type="button" disabled={busy} onClick={() => { setMode("reset-request"); setError(""); setNotice(""); setPendingVerificationEmail(""); setForm((current) => ({ ...current, password: "" })); }}>Forgot password?</button>}
        {(pendingVerificationEmail || (mode === "login" && form.email)) && mode === "login" && <button className="secondary-action account-resend-verification" type="button" disabled={busy} onClick={() => { if (!pendingVerificationEmail) setPendingVerificationEmail(form.email); void resendVerification(); }}>Send a new verification link</button>}
        <p className="account-security-note">Email ownership must be verified before sign-in. Passwords are stored as salted scrypt hashes; StudyLoop cannot read or recover the original password. Verification and recovery emails need a configured Resend sender and API key.</p>
      </section>}

      {notice && <p className="account-message" role="status">{notice}</p>}
      {error && !(storageUnavailable && !account) && <p className="account-error" role="alert">{error}</p>}
      {accountServiceStatus?.mode === "development" && <aside className="settings-note"><strong>Local development only</strong><p>This server listens on this computer. Keep the app local and use sample data until production authentication, verified consent, hosting, and deletion controls have been reviewed.</p></aside>}
    </main>
  );
}
