import { ArrowUpRight, CalendarDays, Check, ChevronDown, Circle, ClipboardCheck, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { addGeneralTask, deleteGeneralTask, resumeSession, setAttendanceRecord, startSession, toggleGeneralTask, toggleTask, toDateKey, updateSelection } from "../state/appSlice.js";
import { isExtensionConfigured, sendExtensionMessage } from "../lib/extensionBridge.js";
import { getAttendanceOverview, listClassOccurrences } from "../lib/attendance.js";
import { focusWindowLabel, getBestFocusWindow } from "../lib/focusInsights.js";
import { getStreakSummary } from "../lib/streaks.js";

const SunriseOrb = lazy(() => import("../components/SunriseOrb.jsx"));

function cardTiltHandlers(enabled) {
  if (!enabled) return {};
  return {
    onPointerMove: (event) => {
      if (event.pointerType !== "mouse") return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      event.currentTarget.style.setProperty("--tilt-x", `${(-y * 6).toFixed(2)}deg`);
      event.currentTarget.style.setProperty("--tilt-y", `${(x * 6).toFixed(2)}deg`);
      event.currentTarget.style.setProperty("--shine-x", `${((x + 0.5) * 100).toFixed(1)}%`);
      event.currentTarget.style.setProperty("--shine-y", `${((y + 0.5) * 100).toFixed(1)}%`);
    },
    onPointerLeave: (event) => {
      event.currentTarget.style.setProperty("--tilt-x", "0deg");
      event.currentTarget.style.setProperty("--tilt-y", "0deg");
    },
  };
}


function daysUntil(dateValue) {
  const today = new Date();
  const target = new Date(`${dateValue}T00:00:00`);
  return Math.max(0, Math.ceil((target - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000));
}

export default function HomePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const app = useSelector((state) => state.app);
  const { subjects, tasks, sessions, selection, activeSession, timetable, calendarEvents } = app;
  const [allow3d, setAllow3d] = useState(false);
  const [extensionInfo, setExtensionInfo] = useState(null);
  const [customLengthOpen, setCustomLengthOpen] = useState(() => ![25, 50, 75].includes(selection.minutes));
  const [customLengthDraft, setCustomLengthDraft] = useState(() => String(selection.minutes));
  const [todoDraft, setTodoDraft] = useState("");
  const [attendanceNow, setAttendanceNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setAttendanceNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phoneOrTablet = window.matchMedia("(max-width: 680px), (pointer: coarse)").matches;
    const userPrefersLess = localStorage.getItem("studyloop.reduceVisualEffects") === "true";
    setAllow3d(!reducedMotion && !userPrefersLess && !phoneOrTablet && (navigator.hardwareConcurrency || 8) > 4);
  }, []);

  useEffect(() => {
    let mounted = true;
    const refreshExtension = async () => {
      if (!isExtensionConfigured()) {
        if (mounted) setExtensionInfo({ checked: true, connected: false });
        return;
      }
      const result = await sendExtensionMessage("GET_STATUS");
      if (!mounted) return;
      const settings = result.response?.settings;
      setExtensionInfo({
        checked: true,
        connected: result.connected,
        hasRules: Boolean(settings?.allowOnlyMode ? settings.allowedSites?.length : settings?.blockedSites?.length),
        blockingActive: Boolean(result.response?.activeSession?.blockingActive),
      });
    };
    void refreshExtension();
    window.addEventListener("focus", refreshExtension);
    return () => { mounted = false; window.removeEventListener("focus", refreshExtension); };
  }, [activeSession?.id, activeSession?.pausedAt, activeSession?.plannedMinutes]);
  const todayKey = toDateKey(attendanceNow);
  const pomodoroBlocks = Math.ceil(selection.minutes / selection.pomodoroWorkMinutes);
  const breakCount = Math.min(Math.max(0, pomodoroBlocks - 1), selection.pomodoroMaxBreaks);
  const estimatedClockMinutes = selection.minutes + (selection.timerMode === "pomodoro" ? breakCount * selection.pomodoroBreakMinutes : 0);
  const formatDuration = (minutes) => `${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} hr ` : ""}${minutes % 60 ? `${minutes % 60} min` : minutes === 60 ? "" : ""}`.trim() || "60 min";
  const nextExam = [...subjects]
    .filter((subject) => subject.examDate && subject.examDate >= todayKey)
    .sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
  const days = nextExam ? daysUntil(nextExam.examDate) : null;
  const todayTasks = tasks.filter((task) => !task.date || task.date === todayKey);
  const todayClasses = useMemo(() => listClassOccurrences(timetable, todayKey, todayKey), [timetable, todayKey]);
  const attendanceRecordMap = useMemo(() => new Map(app.attendanceRecords.map((record) => [`${record.slotId}:${record.date}`, record])), [app.attendanceRecords]);
  const confirmClass = (occurrence, state) => {
    const slot = timetable.find((entry) => entry.id === occurrence.slotId);
    const subject = subjects.find((item) => item.id === slot?.subjectId)
      ?? subjects.find((item) => item.name.trim().toLocaleLowerCase() === slot?.title.trim().toLocaleLowerCase());
    if (!slot || !subject) return;
    dispatch(setAttendanceRecord({
      id: `${occurrence.slotId}-${occurrence.date}`,
      slotId: occurrence.slotId,
      subjectId: subject.id,
      date: occurrence.date,
      state,
      source: "manual",
      finalizedByUser: true,
    }));
  };
  const attendanceRiskCount = useMemo(() => getAttendanceOverview(app).filter((row) => row.lowPercent !== null && (row.lowPercent < row.requirement * 100 || (row.safeBunks !== null && row.safeBunks <= 2))).length, [app]);
  const nextDeadline = [...calendarEvents].filter((event) => event.date >= todayKey).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""))[0];
  const completedCount = todayTasks.filter((task) => task.done).length;
  const dateLabel = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const weeklyStart = new Date();
  weeklyStart.setHours(0, 0, 0, 0);
  weeklyStart.setDate(weeklyStart.getDate() - 6);
  const weeklySessions = sessions.filter((session) => new Date(session.startedAt) >= weeklyStart);
  const weeklyHours = weeklySessions.reduce((sum, session) => sum + Number(session.actualMinutes || 0), 0) / 60;
  const streak = getStreakSummary(sessions).current;
  const bestWindow = getBestFocusWindow(sessions);
  const focusWindow = focusWindowLabel(bestWindow);
  const latestBySubject = new Map();
  sessions.forEach((session) => {
    const date = new Date(session.startedAt);
    if (!latestBySubject.has(session.subjectId) || latestBySubject.get(session.subjectId) < date) latestBySubject.set(session.subjectId, date);
  });
  const idleSubject = subjects.map((subject) => ({ ...subject, lastStudied: latestBySubject.get(subject.id) })).sort((a, b) => (a.lastStudied?.getTime() ?? 0) - (b.lastStudied?.getTime() ?? 0)).find((subject) => !subject.lastStudied || (Date.now() - subject.lastStudied.getTime()) / 86_400_000 >= 7);

  const begin = () => {
    if (!activeSession) dispatch(startSession());
    else if (activeSession.pausedAt) dispatch(resumeSession());
    navigate("/session");
  };

  const extensionHint = (() => {
    if (!extensionInfo?.checked) return "Checking site-blocking connection…";
    if (!extensionInfo.connected) return "Site blocking is not connected. Check Settings to connect the optional extension.";
    if (!extensionInfo.permissionsGranted) return "Chrome site access is not granted. Save the site list in the extension popup to enable blocking.";
    if (!extensionInfo.hasRules) return "Your blocked-sites list is empty. Add sites in the StudyLoop Focus extension popup.";
    if (activeSession?.pausedAt) return "Site blocking is paused with this focus session.";
    if (activeSession && extensionInfo.blockingActive) return `Site blocking is active for this ${activeSession.mode} session.`;
    if (activeSession) return "Site blocking has not synced for this session. Check the extension connection.";
    return "Site blocking is ready for screen and paper sessions.";
  })();
  const showExtensionSettings = (!extensionInfo?.connected || !extensionInfo.permissionsGranted || !extensionInfo.hasRules || (activeSession && !activeSession.pausedAt && !extensionInfo.blockingActive));

  return (
    <main className="home-page">
      <div className="home-orb-layer" aria-hidden="true">{allow3d ? <Suspense fallback={<div className="home-orb-scene orb-static-only"><div className="home-orb-fallback"><span /><i /><b /></div></div>}><SunriseOrb animate={!activeSession} /></Suspense> : <div className="home-orb-scene orb-static-only"><div className="home-orb-fallback"><span /><i /><b /></div></div>}</div>
      <div className="home-intro">
        <p className="eyebrow"><span className="eyebrow-dot" /> {dateLabel}</p>
        <p className="welcome-line">Study habits and scores, in one place.</p>
      </div>

      <section className="hero-block" aria-label="Upcoming exam">
        <div className="hero-number-wrap">
          <span className="hero-number">{days ?? "—"}</span>
          <span className="hero-unit">days<br />to go</span>
        </div>
        <div className="hero-copy">
          <p className="eyebrow">Next exam</p>
          <h1>{nextExam ? `${nextExam.name} exam` : "Your next exam"}</h1>
          <p className="hero-detail">{nextExam ? `Exam date: ${new Date(`${nextExam.examDate}T00:00:00`).toLocaleDateString("en", { month: "long", day: "numeric" })}` : "Add an exam date to see your countdown"}</p>
        </div>
      </section>

      <section className="home-grid">
        <div className={`start-card home-tilt-card${activeSession ? " motion-paused" : ""}`} {...cardTiltHandlers(!activeSession)}>
          <div className="card-heading">
            <div><p className="eyebrow ink-eyebrow">Ready to focus</p><h2>Start a focus session</h2></div>
          </div>

          <label className="field-label" htmlFor="subject-choice">What are you studying?</label>
          <div className="select-wrap">
            <select id="subject-choice" disabled={!subjects.length || Boolean(activeSession)} value={selection.subjectId} onChange={(event) => dispatch(updateSelection({ subjectId: event.target.value }))}>
              {!subjects.length && <option value="">Add a subject first</option>}
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
            <ChevronDown size={17} aria-hidden="true" />
          </div>

          <div className="field-row">
            <fieldset className="field-group">
              <legend className="field-label">Study mode</legend>
              <div className="segmented-control">
                <button type="button" disabled={Boolean(activeSession)} aria-pressed={selection.mode === "screen"} className={selection.mode === "screen" ? "selected" : ""} onClick={() => dispatch(updateSelection({ mode: "screen" }))}><Moon size={15} /> Screen</button>
                <button type="button" disabled={Boolean(activeSession)} aria-pressed={selection.mode === "paper"} className={selection.mode === "paper" ? "selected" : ""} onClick={() => dispatch(updateSelection({ mode: "paper" }))}><Sun size={15} /> Paper</button>
              </div>
            </fieldset>
            <fieldset className="field-group length-group">
              <legend className="field-label">Session length</legend>
              <div className="duration-control">
              {[25, 50, 75].map((minutes) => <button key={minutes} type="button" disabled={Boolean(activeSession)} aria-pressed={!customLengthOpen && selection.minutes === minutes} className={!customLengthOpen && selection.minutes === minutes ? "selected" : ""} onClick={() => { setCustomLengthOpen(false); setCustomLengthDraft(String(minutes)); dispatch(updateSelection({ minutes })); }}>{minutes}<small>m</small></button>)}
              <button type="button" disabled={Boolean(activeSession)} aria-pressed={customLengthOpen} className={customLengthOpen ? "selected" : ""} onClick={() => { const minutes = [25, 50, 75].includes(selection.minutes) ? 30 : selection.minutes; setCustomLengthOpen(true); setCustomLengthDraft(String(minutes)); dispatch(updateSelection({ minutes })); }}>Custom</button>
              </div>
              {customLengthOpen && <label className="custom-duration-field"><span>Minutes</span><input type="number" inputMode="numeric" min="5" max="240" step="1" value={customLengthDraft} disabled={Boolean(activeSession)} aria-label="Custom focus session length in minutes" aria-describedby="custom-duration-help" onChange={(event) => { const value = event.target.value; setCustomLengthDraft(value); const minutes = Number(value); if (Number.isInteger(minutes) && minutes >= 5 && minutes <= 240) dispatch(updateSelection({ minutes })); }} /><small id="custom-duration-help">Choose 5–240 minutes.</small></label>}
            </fieldset>
          </div>

          <fieldset className="field-group timer-style-group">
            <legend className="field-label">Timer style</legend>
            <div className="segmented-control timer-style-control">
              <button type="button" disabled={Boolean(activeSession)} aria-pressed={selection.timerMode !== "pomodoro"} className={selection.timerMode !== "pomodoro" ? "selected" : ""} onClick={() => dispatch(updateSelection({ timerMode: "standard" }))}>Standard</button>
              <button type="button" disabled={Boolean(activeSession)} aria-pressed={selection.timerMode === "pomodoro"} className={selection.timerMode === "pomodoro" ? "selected" : ""} onClick={() => dispatch(updateSelection({ timerMode: "pomodoro" }))}>Pomodoro</button>
            </div>
            {selection.timerMode === "pomodoro" && <div className="pomodoro-settings-row">
              <label>Focus block<select disabled={Boolean(activeSession)} value={selection.pomodoroWorkMinutes} onChange={(event) => dispatch(updateSelection({ pomodoroWorkMinutes: Number(event.target.value) }))}><option value={25}>25 minutes</option><option value={50}>50 minutes</option></select></label>
              <label>Break<select disabled={Boolean(activeSession)} value={selection.pomodoroBreakMinutes} onChange={(event) => dispatch(updateSelection({ pomodoroBreakMinutes: Number(event.target.value) }))}>{Array.from({ length: 11 }, (_, index) => index + 5).map((minutes) => <option value={minutes} key={minutes}>{minutes} minutes</option>)}</select></label>
              <label>Break limit<select disabled={Boolean(activeSession)} value={selection.pomodoroMaxBreaks} onChange={(event) => dispatch(updateSelection({ pomodoroMaxBreaks: Number(event.target.value) }))}>{[0, 1, 2, 3, 4].map((count) => <option value={count} key={count}>{count === 0 ? "No breaks" : `${count} ${count === 1 ? "break" : "breaks"} max`}</option>)}</select></label>
            </div>}
          </fieldset>

          <div className="home-timer-preview" role="status" aria-live="polite">
            <span className="timer-preview-label">Timer preview</span>
            <strong>{formatDuration(selection.minutes)} focus time</strong>
            {selection.timerMode === "pomodoro"
              ? <span>{pomodoroBlocks} focus {pomodoroBlocks === 1 ? "block" : "blocks"} · {breakCount} {breakCount === 1 ? "break" : "breaks"} planned (limit {selection.pomodoroMaxBreaks}) · about {formatDuration(estimatedClockMinutes)} total</span>
              : <span>One continuous focus timer · no scheduled breaks</span>}
          </div>

          {subjects.length ? <button className="start-button" type="button" disabled={customLengthOpen && (!Number.isInteger(Number(customLengthDraft)) || Number(customLengthDraft) < 5 || Number(customLengthDraft) > 240)} onClick={begin}><span>{activeSession ? activeSession.pausedAt ? "Resume focus" : "Open live session" : `Start ${selection.minutes}-minute focus`}</span><ArrowUpRight size={19} strokeWidth={2.1} /></button> : <button className="start-button" type="button" onClick={() => navigate("/subjects")}><span>Add your first subject</span><ArrowUpRight size={19} strokeWidth={2.1} /></button>}
          <p className="extension-hint" role="status"><span>{extensionHint}</span>{showExtensionSettings && <button type="button" onClick={() => navigate("/settings")}>Check Settings</button>}</p>
        </div>

        <section className={`today-panel home-tilt-card${activeSession ? " motion-paused" : ""}`} aria-labelledby="today-heading" {...cardTiltHandlers(!activeSession)}>
          <div className="today-heading-row">
            <div><h2 id="today-heading">Today’s plan</h2></div>
            <span className="task-count">{completedCount}/{todayTasks.length} done</span>
          </div>
          <div className="task-list">
            {todayTasks.map((task) => (
              <button key={task.id} aria-pressed={task.done} className={`task-row${task.done ? " task-done" : ""}${task.next && !task.done ? " task-next" : ""}`} type="button" onClick={() => dispatch(toggleTask(task.id))}>
                <span className="task-check">{task.done && <Check size={13} strokeWidth={2.5} />}</span>
                <span className="task-time">{task.time}</span>
                <span className="task-copy"><strong>{task.title}</strong><small>{subjects.find((subject) => subject.id === task.subjectId)?.name ?? task.subject ?? "Study block"} <span>·</span> {task.kind}</small></span>
                {task.next && !task.done && <span className="next-tag">Next</span>}
              </button>
            ))}
          </div>
          {idleSubject && <div className="idle-note"><span className="idle-pulse" /><span><strong>{idleSubject.name}</strong> {idleSubject.lastStudied ? "could use a little attention" : "hasn’t had a study session yet"}</span><span className="idle-days">{idleSubject.lastStudied ? `${Math.floor((Date.now() - idleSubject.lastStudied.getTime()) / 86_400_000)} days idle` : "Start today"}</span></div>}
          {!todayTasks.length && <p className="today-empty">No tasks on today’s plan. Generate a seven-day plan when you’re ready.</p>}
          <button className="text-link" type="button" onClick={() => navigate("/plan")}>See the full plan <ArrowUpRight size={14} /></button>
        </section>
      </section>

      <section className="home-todo-panel" aria-labelledby="general-todo-heading">
        <div className="home-todo-heading"><div><p className="eyebrow ink-eyebrow">Keep track</p><h2 id="general-todo-heading">General To-do</h2></div><span>{app.generalTasks.filter((task) => !task.done).length} left</span></div>
        <form className="home-todo-add" onSubmit={(event) => { event.preventDefault(); const title = todoDraft.trim(); if (!title) return; dispatch(addGeneralTask({ title })); setTodoDraft(""); }}>
          <input aria-label="Add a general task" maxLength={120} value={todoDraft} onChange={(event) => setTodoDraft(event.target.value)} placeholder="Add something to remember" />
          <button type="submit" disabled={!todoDraft.trim()}><Plus size={15} /> Add task</button>
        </form>
        {app.generalTasks.length ? <ul className="home-todo-list">{app.generalTasks.map((task) => <li key={task.id}><button type="button" className="home-todo-toggle" aria-pressed={task.done} onClick={() => dispatch(toggleGeneralTask(task.id))}>{task.done ? <Check size={16} /> : <Circle size={16} />}<span className={task.done ? "is-done" : ""}>{task.title}</span></button><button type="button" className="home-todo-delete" aria-label={`Delete ${task.title}`} onClick={() => dispatch(deleteGeneralTask(task.id))}><Trash2 size={15} /></button></li>)}</ul> : <p className="home-todo-empty">Tasks you move from a focus session will appear here.</p>}
      </section>

      <section className="home-academic-strip" aria-label="Today's classes and upcoming deadlines">
        <div className="home-academic-block">
          <div className="home-academic-icon"><CalendarDays size={16} /></div>
          <div className="home-academic-copy"><p className="eyebrow">Today’s classes</p>{todayClasses.length ? <div className="home-class-quick-list">{todayClasses.slice(0, 3).map((item) => {
            const record = attendanceRecordMap.get(item.id);
            const ended = item.endMinute <= attendanceNow.getHours() * 60 + attendanceNow.getMinutes();
            const slot = timetable.find((entry) => entry.id === item.slotId);
            const subject = subjects.find((entry) => entry.id === slot?.subjectId) ?? subjects.find((entry) => entry.name.trim().toLocaleLowerCase() === slot?.title.trim().toLocaleLowerCase());
            return <div className="home-class-quick-row" key={item.id}><span className="home-class-quick-title"><strong>{item.startTime}</strong> {item.title}</span>{ended && subject ? <div className="home-class-quick-actions" aria-label={`Attendance for ${item.title}`}><button type="button" aria-pressed={record?.state === "present"} className={record?.state === "present" ? "selected" : ""} onClick={() => confirmClass(item, "present")}>Yes</button><button type="button" aria-pressed={record?.state === "absent"} className={record?.state === "absent" ? "selected" : ""} onClick={() => confirmClass(item, "absent")}>Missed</button></div> : <span className="home-class-quick-status">{record?.state === "present" ? "Here" : record?.state === "absent" ? "Missed" : ended ? "Link subject" : "Upcoming"}</span>}</div>;
          })}</div> : <p>{timetable.length ? "No scheduled classes today." : "Add your timetable to see classes."}</p>}{todayClasses.length > 3 && <small>+{todayClasses.length - 3} more classes</small>}</div>
          <button type="button" className="home-academic-link" onClick={() => navigate("/attendance")}>Review <ArrowUpRight size={13} /></button>
        </div>
        <div className="home-academic-block">
          <div className="home-academic-icon"><ClipboardCheck size={16} /></div>
          <div className="home-academic-copy"><p className="eyebrow">Next deadline</p>{nextDeadline ? <><p><strong>{nextDeadline.title}</strong></p><small>{subjects.find((subject) => subject.id === nextDeadline.subjectId)?.name ?? "Subject"} · {new Date(`${nextDeadline.date}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })}</small></> : <p>Add a quiz or assignment when one is announced.</p>}</div>
          <button type="button" className="home-academic-link" onClick={() => navigate("/attendance")}>Calendar <ArrowUpRight size={13} /></button>
        </div>
        <div className="home-academic-block home-attendance-block">
          <div className="home-academic-icon"><ClipboardCheck size={16} /></div>
          <div className="home-academic-copy"><p className="eyebrow">Attendance</p><p>{attendanceRiskCount ? `${attendanceRiskCount} subject${attendanceRiskCount === 1 ? "" : "s"} need a closer look.` : "Private class records and cautious estimates."}</p></div>
          <button type="button" className="home-academic-link" onClick={() => navigate("/attendance")}>Review <ArrowUpRight size={13} /></button>
        </div>
      </section>

      <section className="week-strip" aria-label="Weekly study summary">
        <div className="week-label"><p className="eyebrow">This week</p></div>
        <div className="week-stat"><strong>{weeklyHours.toFixed(1)} h</strong><span>focus hours · 7 days</span></div>
        <div className="week-stat"><strong>{streak} {streak === 1 ? "day" : "days"}</strong><span>current streak</span></div>
        <div className="week-stat"><strong>{focusWindow}</strong><span>most-loved focus window</span></div>
      </section>
    </main>
  );
}
