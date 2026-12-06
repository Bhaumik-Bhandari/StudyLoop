import { Bell, Chrome, Download, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { clearAllData, setBestFocusReminderEnabled, setDailyAvailableHours, setSessionNotificationsEnabled, setSessionSoundsEnabled, toDateKey } from "../state/appSlice.js";
import { isExtensionConfigured, sendExtensionMessage } from "../lib/extensionBridge.js";
import { focusWindowLabel, getBestFocusWindow } from "../lib/focusInsights.js";
import { playStudyChime } from "../lib/notificationSound.js";

export default function SettingsPage() {
  const dispatch = useDispatch();
  const appState = useSelector((state) => state.app);
  const [extensionStatus, setExtensionStatus] = useState("checking");
  const [extensionSettings, setExtensionSettings] = useState(null);
  const [reduceVisualEffects, setReduceVisualEffects] = useState(() => localStorage.getItem("studyloop.reduceVisualEffects") === "true");
  const [reminderMessage, setReminderMessage] = useState("");
  const [sessionAlertMessage, setSessionAlertMessage] = useState("");
  const [activeCategory, setActiveCategory] = useState("control");
  const bestWindow = getBestFocusWindow(appState.sessions);
  const profileSummary = appState.profile.institutionType === "school"
    ? [appState.profile.school, appState.profile.grade ? `Grade ${appState.profile.grade}` : "", appState.profile.board].filter(Boolean).join(" · ")
    : [appState.profile.college, appState.profile.branch, appState.profile.semester ? `Semester ${appState.profile.semester}` : ""].filter(Boolean).join(" · ");

  useEffect(() => {
    document.documentElement.dataset.reduceVisualEffects = String(reduceVisualEffects);
    localStorage.setItem("studyloop.reduceVisualEffects", String(reduceVisualEffects));
  }, [reduceVisualEffects]);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      if (!isExtensionConfigured()) {
        if (mounted) setExtensionStatus("not-configured");
        return;
      }
      const result = await sendExtensionMessage("GET_STATUS");
      if (mounted) {
        setExtensionStatus(result.connected ? (result.response?.activeSession?.blockingActive ? "active" : result.response?.permissionsGranted ? "connected" : "permission-required") : "unavailable");
        setExtensionSettings(result.connected ? result.response?.settings ?? null : null);
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { mounted = false; window.removeEventListener("focus", refresh); };
  }, []);

  const exportData = () => {
    const payload = {
      product: "StudyLoop local prototype",
      exportedAt: new Date().toISOString(),
      privacy: "This file contains study data, timetable details, attendance records and portal baselines, assessments, daily check-ins, coach chat history, and (when connected) extension site settings. Keep it private.",
      data: {
        schemaVersion: 5,
        profile: appState.profile,
        consentAcceptedAt: appState.consentAcceptedAt,
        subjects: appState.subjects,
        sessions: appState.sessions,
        marks: appState.marks,
        tasks: appState.tasks,
        generalTasks: appState.generalTasks,
        timetable: appState.timetable,
        timetablePeriod: appState.timetablePeriod,
        scheduleConstraints: appState.scheduleConstraints,
        attendanceSettings: appState.attendanceSettings,
        attendanceRequirements: appState.attendanceRequirements,
        attendanceAnchors: appState.attendanceAnchors,
        attendanceRecords: appState.attendanceRecords,
        calendarEvents: appState.calendarEvents,
        dayCheckIns: appState.dayCheckIns,
        coachMessages: appState.coachMessages,
        selection: appState.selection,
        dailyAvailableHours: appState.dailyAvailableHours,
        activeSession: appState.activeSession,
        preferences: appState.preferences,
        extensionSettings,
        extensionSettingsIncluded: extensionSettings !== null,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `studyloop-data-${toDateKey(new Date())}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const deleteData = async () => {
    if (!window.confirm("Delete StudyLoop data saved in this browser, including your profile, subjects, sessions, marks, timetable, attendance, assessment calendar, daily check-ins, coach chat, plan, and connected extension settings? This can’t be undone.")) return;
    const extension = isExtensionConfigured() ? await sendExtensionMessage("CLEAR_USER_DATA") : null;
    dispatch(clearAllData());
    if (extension && !extension.connected) window.alert("Study data was cleared from this app, but the Chrome extension did not respond. Check its popup for any active blocking or saved site lists.");
  };

  const toggleFocusReminder = async () => {
    setReminderMessage("");
    if (appState.preferences.bestFocusReminderEnabled) {
      dispatch(setBestFocusReminderEnabled(false));
      setReminderMessage("Best-focus reminders are off.");
      return;
    }
    if (!bestWindow) {
      setReminderMessage("Rate at least three sessions in the same time window before enabling this reminder.");
      return;
    }
    if (!("Notification" in window)) {
      setReminderMessage("This browser does not support notifications. Your best-focus time is still shown in Insights.");
      return;
    }
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      setReminderMessage("Notifications were not enabled. You can allow them in your browser settings and try again.");
      return;
    }
    dispatch(setBestFocusReminderEnabled(true));
    setReminderMessage("Enabled. StudyLoop can remind you once during your best-rated window when you have been inactive for 30 minutes.");
  };

  const toggleSessionNotifications = async () => {
    setSessionAlertMessage("");
    if (appState.preferences.sessionNotificationsEnabled) {
      dispatch(setSessionNotificationsEnabled(false));
      setSessionAlertMessage("Session notifications are off.");
      return;
    }
    if (!("Notification" in window)) {
      setSessionAlertMessage("This browser does not support desktop notifications. The in-page timer still works.");
      return;
    }
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      setSessionAlertMessage("Notifications were not enabled. You can allow them in your browser settings and try again.");
      return;
    }
    dispatch(setSessionNotificationsEnabled(true));
    setSessionAlertMessage("Enabled. StudyLoop can notify you when a focus block or break ends while this page is in the background.");
  };

  const previewStudyChime = async () => {
    const played = await playStudyChime();
    setSessionAlertMessage(played ? "That was the optional StudyLoop chime." : "This browser could not play the chime. Check that sound is available and not muted.");
  };

  return (
    <main className="content-page settings-page">
      <header className="content-intro">
        <p className="eyebrow">Preferences and privacy</p>
        <h1>Your routine, on your terms.</h1>
        <p>Choose the time you can study each day, and manage the information stored by this local prototype.</p>
      </header>

      <div className="settings-filter" role="tablist" aria-label="Settings categories">
        {[["control", "Control"], ["profile", "Profile"], ["data", "Data"], ["extension", "Extension"]].map(([value, label]) => <button key={value} id={`settings-tab-${value}`} role="tab" type="button" aria-selected={activeCategory === value} aria-controls={`settings-panel-${value}`} className={activeCategory === value ? "selected" : ""} onClick={() => setActiveCategory(value)}>{label}</button>)}
      </div>

      <div id="settings-panel-control" role="tabpanel" aria-labelledby="settings-tab-control" hidden={activeCategory !== "control"}>
      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Display preference</p><h2>Reduce visual effects</h2><p>Use still backgrounds and simpler motion for a calmer, lighter experience.</p></div>
        <label className="effects-toggle"><input type="checkbox" checked={reduceVisualEffects} onChange={(event) => setReduceVisualEffects(event.target.checked)} /><span className="effects-toggle-track" aria-hidden="true" /><span>{reduceVisualEffects ? "On" : "Off"}</span></label>
      </section>

      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Planning preference</p><h2>Available study time</h2><p>Your plan uses this as a guide to how many short study blocks to suggest each day.</p></div>
        <label className="hours-setting"><span>Hours per day</span><select value={appState.dailyAvailableHours} onChange={(event) => dispatch(setDailyAvailableHours(event.target.value))}>{Array.from({ length: 23 }, (_, index) => (index + 2) / 2).map((hours) => <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}</select></label>
      </section>
      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Gentle reminder</p><h2>Best-focus window</h2><p>{bestWindow ? `Your most-loved time is ${focusWindowLabel(bestWindow)}, based on ${bestWindow.count} session ratings. With your permission, StudyLoop can send one quiet reminder in that window if the app is hidden or you have not interacted with it for 30 minutes. It will not interrupt an active focus session. Keep StudyLoop open in a browser window for the reminder to run.` : "Rate at least three focus sessions in the same two-hour window to discover your most-loved time. Then you can opt into one reminder a day."}</p>{reminderMessage && <p className="focus-reminder-message" role="status">{reminderMessage}</p>}</div>
        <button className="secondary-action focus-reminder-toggle" type="button" disabled={!bestWindow && !appState.preferences.bestFocusReminderEnabled} aria-pressed={appState.preferences.bestFocusReminderEnabled} onClick={toggleFocusReminder}><Bell size={15} />{appState.preferences.bestFocusReminderEnabled ? "Turn reminder off" : "Enable reminder"}</button>
      </section>
      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Session alerts</p><h2>Know when a block ends</h2><p>Opt in to a desktop notification when a focus block or break ends while this page is in the background. A soft two-note chime is optional. Browser and device settings can still mute alerts; keep this page open for timer alerts.</p>{sessionAlertMessage && <p className="focus-reminder-message" role="status">{sessionAlertMessage}</p>}</div>
        <div className="settings-actions"><button className="secondary-action focus-reminder-toggle" type="button" aria-pressed={appState.preferences.sessionNotificationsEnabled} onClick={() => void toggleSessionNotifications()}><Bell size={15} />{appState.preferences.sessionNotificationsEnabled ? "Turn alerts off" : "Enable alerts"}</button><button className="secondary-action focus-reminder-toggle" type="button" aria-pressed={appState.preferences.sessionSoundsEnabled} onClick={() => dispatch(setSessionSoundsEnabled(!appState.preferences.sessionSoundsEnabled))}>{appState.preferences.sessionSoundsEnabled ? "Turn sound off" : "Turn sound on"}</button><button className="quiet-action" type="button" disabled={!appState.preferences.sessionSoundsEnabled} onClick={() => void previewStudyChime()}>Preview chime</button></div>
      </section>
      </div>

      <div id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile" hidden={activeCategory !== "profile"}>

      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Local profile</p><h2>{profileSummary || "Add your study details"}</h2><p>Your school or college profile, study level, and optional private real name stay in this browser. The real name is only used to match your own imported records; friends see your separate account display name.</p></div>
        <Link className="secondary-action" to="/onboarding">Review profile and consent</Link>
      </section>

      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Study coach</p><h2>Timetable and availability</h2><p>Review your weekly classes, fixed commitments, study window, and coach history. The timetable stays in this browser unless you choose AI assistance.</p></div>
        <Link className="secondary-action" to="/coach">Open timetable coach</Link>
      </section>

      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Attendance and deadlines</p><h2>Class records, portal baselines, and assessments</h2><p>Attendance is manual and private in this version. Estimates show a range; college profiles can use low-end values for target and safe-bunk guidance. School profiles show attendance records without college targets. No location is collected.</p></div>
        <Link className="secondary-action" to="/attendance">Open attendance</Link>
      </section>
      </div>

      <div id="settings-panel-data" role="tabpanel" aria-labelledby="settings-tab-data" hidden={activeCategory !== "data"}>
      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Optional local backup</p><h2>Use a local account</h2><p>Create an account on this computer’s StudyLoop API, then explicitly back up or restore study data to the MongoDB configured in <code>.env</code>. Keep that database local for this prototype. Backups are not automatic.</p></div>
        <Link className="secondary-action" to="/account">Manage local account</Link>
      </section>

      <section className="settings-section privacy-section">
        <div className="settings-copy"><p className="eyebrow">Data control</p><h2>Browser copy, optional local backup</h2><p>Your working data stays in this browser. If you create a local account and choose Back up, a copy is stored in the MongoDB configured for this computer’s StudyLoop API. Its URI can point to a remote database, so keep it local for this prototype. Nothing syncs automatically. Anyone with access to this browser profile may be able to see its local data.</p></div>
        <span className="privacy-status"><ShieldCheck size={16} /> Local demo data</span>
      </section>

      <section className="settings-section data-actions-section">
        <div className="settings-copy"><p className="eyebrow">Your data</p><h2>Export or delete</h2><p>Export your study records, timetable, attendance, portal baselines, assessment calendar, daily check-ins, coach history, and connected extension settings. Delete clears local study data and connected extension settings.</p></div>
        <div className="settings-actions"><button className="secondary-action" type="button" onClick={exportData}><Download size={16} />Export my data</button><button className="delete-action" type="button" onClick={deleteData}><Trash2 size={15} />Delete my data</button></div>
      </section>

      <aside className="settings-note"><strong>Before inviting friends</strong><p>Email verification and password recovery are implemented, but only work when the account database and verified email sender are configured. This prototype is not ready for a student pilot: it has no production hosting, automatic study-data sync, monitored backups, or completed privacy and account-isolation review.</p></aside>
      </div>

      <div id="settings-panel-extension" role="tabpanel" aria-labelledby="settings-tab-extension" hidden={activeCategory !== "extension"}>
      <section className="settings-section">
        <div className="settings-copy"><p className="eyebrow">Optional Chrome extension</p><h2>{extensionStatus === "active" ? "Blocking is active" : extensionStatus === "connected" ? "Extension connected" : extensionStatus === "permission-required" ? "Chrome site access needed" : extensionStatus === "not-configured" ? "Extension not connected" : extensionStatus === "unavailable" ? "Extension not responding" : "Checking extension"}</h2><p>When installed and connected, the extension blocks configured websites during screen and paper sessions. Choose common distractions like Instagram or YouTube in its popup, or add other domains. It cannot lock installed Windows or phone apps. Blocking pauses when you pause the focus session.</p>{extensionStatus === "permission-required" && <p className="extension-setup-note">Open the StudyLoop Focus popup and save your choices. Chrome will ask permission to apply the rules. Allow-only mode needs access to all websites so it can block sites outside your allowlist.</p>}{extensionStatus === "unavailable" && <p className="extension-setup-note">Check that StudyLoop Focus is enabled at <code>chrome://extensions</code>, then refresh this page.</p>}<div className="settings-extension-actions"><a className="secondary-action extension-download" href="/downloads/studyloop-focus-extension-v0.2.2.zip" download><Download size={15} />Download extension ZIP</a><Link className="extension-setup-link" to="/extension-setup">Full setup guide <span aria-hidden="true">→</span></Link></div></div>
        <span className="privacy-status"><ShieldCheck size={16} />{extensionStatus === "active" ? "Session active" : extensionStatus === "connected" ? "Ready" : extensionStatus === "permission-required" ? "Grant access" : "Optional"}</span>
      </section>
      <section className="settings-extension-guide" aria-labelledby="settings-extension-guide-title">
        <div className="settings-extension-guide-heading"><Chrome size={18} /><div><p className="eyebrow">One-time setup</p><h2 id="settings-extension-guide-title">How to use StudyLoop Focus</h2></div></div>
        <ol>
          <li><strong>Download and extract</strong><span>Save the ZIP above, then extract it to a folder you will keep on this device.</span></li>
          <li><strong>Load it in your browser</strong><span>In Chrome open <code>chrome://extensions</code>; in Edge open <code>edge://extensions</code>. Turn on Developer mode, choose <em>Load unpacked</em>, then select the extracted folder.</span></li>
          <li><strong>Select apps and sites</strong><span>Open the StudyLoop Focus toolbar popup and tick apps such as Instagram, TikTok, YouTube, or Reddit. Add extra website domains if needed, then save and approve the browser’s site-access prompt. The extension blocks their websites, not installed apps.</span></li>
          <li><strong>Start a focus session</strong><span>Return to StudyLoop and start a screen or paper focus session. Website blocking follows its timer and pauses when you pause.</span></li>
        </ol>
        <p className="settings-extension-footnote">In allow-only mode, type names like Google Docs, Google Classroom, Moodle, or Wikipedia in the popup’s study-site field. College-specific portals can be entered as a domain. Known names are matched on your device without sending your choices to an AI service.</p>
        <p className="settings-extension-footnote"><strong>Already installed an earlier version?</strong> Extract this update into the same folder as StudyLoop Focus, open <code>chrome://extensions</code> or <code>edge://extensions</code>, and press <em>Reload</em>. Then reopen its toolbar popup to see the app choices. Downloaded extensions need one-time Developer mode setup; one-click installation requires a browser-store listing.</p>
      </section>
      </div>
    </main>
  );
}
