import { ArrowLeft, Check, Circle, Pause, Play, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { addSessionTask, attachServerSession, completePomodoroPhase, extendSession, finishSession, moveIncompleteSessionTasksToGeneral, pauseSession, resumeSession, toggleSessionTask } from "../state/appSlice.js";
import { isExtensionConfigured, sendExtensionMessage, syncExtensionSession } from "../lib/extensionBridge.js";
import { endVerifiedFocusSession, pauseVerifiedFocusSession, resumeVerifiedFocusSession, startVerifiedFocusSession } from "../lib/focusSessionApi.js";
import { playStudyChime } from "../lib/notificationSound.js";

function formatClock(seconds) {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export default function SessionPage() {
  const activeSession = useSelector((state) => state.app.activeSession);
  const preferences = useSelector((state) => state.app.preferences);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());
  const [rating, setRating] = useState(4);
  const [taskDraft, setTaskDraft] = useState("");
  const [ending, setEnding] = useState(false);
  const paused = Boolean(activeSession?.pausedAt);
  const pomodoro = activeSession?.timerMode === "pomodoro";
  const elapsedSeconds = activeSession
    ? Math.max(0, Math.floor(((activeSession.pausedAt ?? now) - activeSession.startedAt - Number(activeSession.pausedTotalMs ?? 0)) / 1000))
    : 0;
  const completedFocusMs = Number(activeSession?.pomodoroFocusElapsedMs ?? 0);
  const phaseLengthMs = pomodoro
    ? activeSession.pomodoroPhase === "break"
      ? Number(activeSession.pomodoroBreakMinutes) * 60_000
      : activeSession.pomodoroPhase === "complete"
        ? 0
        : Math.min(Number(activeSession.pomodoroWorkMinutes) * 60_000, Math.max(0, activeSession.plannedMinutes * 60_000 - completedFocusMs))
    : Number(activeSession?.plannedMinutes ?? 0) * 60_000;
  const phaseElapsedMs = pomodoro
    ? Number(activeSession?.pomodoroPhaseElapsedMs ?? 0) + (paused ? 0 : Math.max(0, now - Number(activeSession?.pomodoroPhaseStartedAt ?? now)))
    : elapsedSeconds * 1000;
  const pomodoroFocusTotalMs = completedFocusMs + (pomodoro && activeSession?.pomodoroPhase === "focus" ? phaseElapsedMs : 0);
  const pomodoroGoalReached = pomodoro && (activeSession?.pomodoroPhase === "complete" || pomodoroFocusTotalMs >= Number(activeSession?.plannedMinutes ?? 0) * 60_000);
  const phaseRemainingSeconds = pomodoro
    ? Math.max(0, Math.ceil((phaseLengthMs - phaseElapsedMs) / 1000))
    : Math.max(0, Number(activeSession?.plannedMinutes ?? 0) * 60 - elapsedSeconds);
  const phaseProgress = pomodoroGoalReached ? 1 : Math.min(1, Math.max(0, phaseElapsedMs / Math.max(1, phaseLengthMs)));
  const sessionTasks = activeSession?.sessionTasks ?? [];
  const incompleteTasks = sessionTasks.filter((task) => !task.done);
  const [lastActivityAt, setLastActivityAt] = useState(Date.now());
  const [checkIn, setCheckIn] = useState(false);
  const [blockingStatus, setBlockingStatus] = useState("checking");
  const [streakTracking, setStreakTracking] = useState("checking");
  const dialogRef = useRef(null);
  const pauseButtonRef = useRef(null);
  const dialogWasOpen = useRef(false);
  const previousVerifiedActivity = useRef(null);
  const activeSessionRef = useRef(activeSession);
  const alertMilestoneRef = useRef(null);
  const startRequests = useRef(new Map());
  const endedSessionIds = useRef(new Set());
  activeSessionRef.current = activeSession;

  useEffect(() => {
    if (!activeSession) return undefined;
    if (activeSession.serverSessionId) {
      setStreakTracking("verified");
      return undefined;
    }
    setStreakTracking("checking");
    const startRequest = startVerifiedFocusSession({
      clientSessionId: activeSession.id,
      plannedMinutes: activeSession.plannedMinutes,
      mode: activeSession.mode,
      active: !paused && (!pomodoro || activeSession.pomodoroPhase === "focus"),
    });
    startRequests.current.set(activeSession.id, startRequest);
    void startRequest.then(async (result) => {
      if (endedSessionIds.current.has(activeSession.id)) return;
      dispatch(attachServerSession({ clientSessionId: activeSession.id, serverSessionId: result.session.sessionId }));
      setStreakTracking("verified");
      const current = activeSessionRef.current;
      if (!current || current.id !== activeSession.id) return;
      const shouldBeRunning = !current.pausedAt && (current.timerMode !== "pomodoro" || current.pomodoroPhase === "focus");
      if (!shouldBeRunning) await pauseVerifiedFocusSession(activeSession.id);
    }).catch((error) => {
      setStreakTracking(error.status === 401 || error.status === 403 ? "sign-in" : "unavailable");
    }).finally(() => { startRequests.current.delete(activeSession.id); });
  }, [activeSession?.id, activeSession?.serverSessionId]);

  useEffect(() => {
    if (!activeSession?.serverSessionId) {
      previousVerifiedActivity.current = null;
      return;
    }
    const activeForCredit = !paused && (!pomodoro || activeSession.pomodoroPhase === "focus");
    if (previousVerifiedActivity.current === null) {
      previousVerifiedActivity.current = activeForCredit;
      return;
    }
    if (previousVerifiedActivity.current === activeForCredit) return;
    previousVerifiedActivity.current = activeForCredit;
    const operation = activeForCredit ? resumeVerifiedFocusSession : pauseVerifiedFocusSession;
    void operation(activeSession.id).catch(() => setStreakTracking("unavailable"));
  }, [activeSession?.id, activeSession?.serverSessionId, activeSession?.pomodoroPhase, paused, pomodoro]);

  useEffect(() => {
    if (!activeSession || paused || pomodoroGoalReached) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeSession, paused, pomodoroGoalReached]);

  useEffect(() => {
    if (!activeSession) return undefined;
    let mounted = true;
    const updateBlockingStatus = async () => {
      if (!isExtensionConfigured()) {
        if (mounted) setBlockingStatus("not-configured");
        return;
      }
      let result;
      if (activeSession.timerMode === "pomodoro" && activeSession.pomodoroPhase === "complete") {
        result = await sendExtensionMessage("END_SESSION", { sessionId: activeSession.id });
      } else if (activeSession.timerMode === "pomodoro" && activeSession.pomodoroPhase === "break" && !activeSession.pausedAt) {
        result = await syncExtensionSession({ ...activeSession, pausedAt: Date.now() });
      } else {
        result = await syncExtensionSession(activeSession);
      }
      if (!mounted) return;
      if (!result.connected) {
        setBlockingStatus("unavailable");
        return;
      }
      const response = result.response;
      if (!response?.permissionsGranted) setBlockingStatus("permission-required");
      else if (response.settings?.allowOnlyMode ? !response.settings.allowedSites?.length : !response.settings?.blockedSites?.length) setBlockingStatus("no-sites");
      else if (activeSession.pausedAt) setBlockingStatus("paused");
      else if (response.activeSession?.blockingActive) setBlockingStatus("active");
      else setBlockingStatus("not-active");
    };
    void updateBlockingStatus();
    window.addEventListener("focus", updateBlockingStatus);
    return () => { mounted = false; window.removeEventListener("focus", updateBlockingStatus); };
  }, [activeSession?.id, activeSession?.mode, activeSession?.pausedAt, activeSession?.plannedMinutes, activeSession?.startedAt, activeSession?.timerMode, activeSession?.pomodoroPhase]);

  useEffect(() => {
    if (!activeSession) return undefined;
    const markActivity = () => setLastActivityAt(Date.now());
    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity);
    window.addEventListener("touchstart", markActivity, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("touchstart", markActivity);
    };
  }, [activeSession]);

  useEffect(() => {
    if (activeSession && !paused && !(pomodoro && activeSession.pomodoroPhase === "break") && !ending && !checkIn && now - lastActivityAt >= 15 * 60_000) setCheckIn(true);
  }, [activeSession, checkIn, ending, lastActivityAt, now, paused, pomodoro]);

  useEffect(() => {
    if (checkIn || ending) {
      dialogWasOpen.current = true;
      window.requestAnimationFrame(() => dialogRef.current?.querySelector("button:not([disabled]), input:not([disabled])")?.focus());
    } else if (dialogWasOpen.current) {
      dialogWasOpen.current = false;
      pauseButtonRef.current?.focus();
    }
  }, [checkIn, ending]);

  useEffect(() => {
    if (!pomodoro || paused || activeSession.pomodoroPhase === "complete" || phaseElapsedMs < phaseLengthMs) return;
    const completedThisFocusBlock = activeSession.pomodoroPhase === "focus" ? phaseLengthMs : 0;
    const nextFocusTotal = Number(activeSession.pomodoroFocusElapsedMs ?? 0) + completedThisFocusBlock;
    dispatch(completePomodoroPhase({
      phase: activeSession.pomodoroPhase === "focus"
        ? nextFocusTotal >= activeSession.plannedMinutes * 60_000 ? "complete" : Number(activeSession.pomodoroBreaksTaken ?? 0) < Number(activeSession.pomodoroMaxBreaks ?? 2) ? "break" : "complete"
        : "focus",
      startedAt: Date.now(),
      focusElapsedMs: completedThisFocusBlock,
    }));
  }, [activeSession?.id, activeSession?.pomodoroPhase, activeSession?.pomodoroFocusElapsedMs, activeSession?.plannedMinutes, dispatch, phaseElapsedMs, phaseLengthMs, pomodoro, paused]);

  useEffect(() => {
    if (!activeSession) {
      alertMilestoneRef.current = null;
      return;
    }
    const current = {
      id: activeSession.id,
      phase: pomodoro ? activeSession.pomodoroPhase : "focus",
      paused,
      reached: pomodoro ? activeSession.pomodoroPhase === "complete" : !paused && phaseRemainingSeconds === 0,
    };
    const previous = alertMilestoneRef.current;
    alertMilestoneRef.current = current;
    if (!previous || previous.id !== current.id) return;

    let title = "";
    let body = "";
    if (previous.phase === "break" && current.phase === "focus" && !current.paused) {
      title = "Break finished";
      body = "Your focus timer has resumed. Pick up where you left off.";
    } else if (previous.phase === "focus" && current.phase === "break" && !current.paused) {
      title = "Focus block complete";
      body = "Your break is ready. Stretch, drink some water, or finish it whenever you like.";
    } else if (!previous.reached && current.reached && !current.paused) {
      title = "Focus time complete";
      body = pomodoro && pomodoroFocusTotalMs < Number(activeSession.plannedMinutes ?? 0) * 60_000
        ? "Your break limit is used. Continue focusing or finish the session when you’re ready."
        : "You reached your planned focus time. Finish whenever you’re ready.";
    }
    if (!title) return;

    if (preferences.sessionSoundsEnabled) void playStudyChime();
    if (preferences.sessionNotificationsEnabled && document.visibilityState === "hidden" && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try { new Notification(title, { body, tag: `studyloop-session-${activeSession.id}-${title.toLowerCase().replaceAll(" ", "-")}`, silent: true }); } catch { /* Keep the in-page timer available if notifications are blocked. */ }
    }
  }, [activeSession?.id, activeSession?.pomodoroPhase, activeSession?.pomodoroFocusElapsedMs, activeSession?.plannedMinutes, document.visibilityState, paused, phaseRemainingSeconds, pomodoro, pomodoroFocusTotalMs, preferences.sessionNotificationsEnabled, preferences.sessionSoundsEnabled]);

  if (!activeSession) {
    return <main className="content-page empty-session"><div className="empty-panel"><span className="eyebrow">No session running</span><h1>Ready when you are</h1><p>Choose a subject and start a focus block from Home.</p><Link className="secondary-button" to="/">Back to Home <ArrowLeft size={15} /></Link></div></main>;
  }

  const closeSession = async () => {
    const actualMinutes = Math.max(1, Math.min(720, Math.round((pomodoro ? pomodoroFocusTotalMs : elapsedSeconds * 1000) / 60_000)));
    endedSessionIds.current.add(activeSession.id);
    let serverSessionId = activeSession.serverSessionId;
    const pendingStart = startRequests.current.get(activeSession.id);
    if (!serverSessionId && pendingStart) {
      try { serverSessionId = (await pendingStart).session.sessionId; } catch { /* Keep the local session available if account sync failed. */ }
    }
    if (serverSessionId) await endVerifiedFocusSession(activeSession.id).catch(() => setStreakTracking("unavailable"));
    await sendExtensionMessage("END_SESSION", { sessionId: activeSession.id });
    dispatch(finishSession({ actualMinutes, focusRating: rating }));
    navigate("/");
  };

  const respondToCheckIn = (answer) => {
    setCheckIn(false);
    if (answer === "done") {
      setEnding(true);
      return;
    }
    setLastActivityAt(Date.now());
  };

  const blockingCopy = {
    checking: "Checking site-blocking connection…",
    "not-configured": "Site blocking is not connected. The focus timer still works without the extension.",
    unavailable: "The focus extension did not respond. Site blocking may be off.",
    "permission-required": "Chrome site access is needed before this session can block sites.",
    "no-sites": "No sites are configured to block.",
    paused: "Site blocking is paused with this session.",
    active: `Site blocking is active for this ${activeSession.mode} session.`,
    "not-active": "Site blocking has not synced for this session.",
  }[blockingStatus];
  const shouldLinkSettings = ["not-configured", "unavailable", "permission-required", "no-sites", "not-active"].includes(blockingStatus);

  const togglePause = () => {
    if (paused) dispatch(resumeSession());
    else dispatch(pauseSession());
  };

  const takeBreak = () => {
    if (!pomodoro || paused || activeSession.pomodoroPhase !== "focus" || Number(activeSession.pomodoroBreaksTaken ?? 0) >= Number(activeSession.pomodoroMaxBreaks ?? 2)) return;
    dispatch(completePomodoroPhase({ phase: "break", startedAt: Date.now(), focusElapsedMs: phaseElapsedMs }));
  };

  const finishBreakEarly = () => {
    if (!pomodoro || paused || activeSession.pomodoroPhase !== "break") return;
    dispatch(completePomodoroPhase({ phase: "focus", startedAt: Date.now() }));
  };

  const keepDialogKeyboardTrapped = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (checkIn) {
        setCheckIn(false);
        setLastActivityAt(Date.now());
      } else {
        setEnding(false);
      }
      return;
    }
    if (event.key !== "Tab") return;
    const controls = [...event.currentTarget.querySelectorAll("button:not([disabled]), input:not([disabled])")];
    if (!controls.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <main className="session-page">
      <Link className="back-link" to="/"><ArrowLeft size={15} /> Leave session view</Link>
      <div className="session-orbit" aria-hidden="true"><span /><span /><span /></div>
      <p className="eyebrow session-kicker">{activeSession.mode === "screen" ? "Screen session" : "Paper session"}{pomodoro && <span>· Pomodoro</span>}</p>
      <h1 className="session-subject">{activeSession.subjectName}</h1>
      <div className={`session-timer-dial${pomodoro && activeSession.pomodoroPhase === "break" ? " is-break" : ""}`} aria-hidden="true">
        <svg viewBox="0 0 240 240"><circle className="session-timer-track" cx="120" cy="120" r="106" /><circle className="session-timer-value" cx="120" cy="120" r="106" style={{ strokeDasharray: `${2 * Math.PI * 106}`, strokeDashoffset: `${2 * Math.PI * 106 * (1 - phaseProgress)}` }} /></svg>
        <div className="session-timer-reading">
          <span className="session-timer-phase">{pomodoro ? activeSession.pomodoroPhase === "complete" ? pomodoroFocusTotalMs >= Number(activeSession.plannedMinutes ?? 0) * 60_000 ? "Goal reached" : "Break limit reached" : activeSession.pomodoroPhase === "break" ? "Break" : "Focus block" : paused ? "Paused" : pomodoroGoalReached || phaseRemainingSeconds === 0 ? "Goal reached" : "Time left"}</span>
          <div className="session-clock" role="timer" aria-label={`${pomodoro ? activeSession.pomodoroPhase : "session"} time remaining ${formatClock(phaseRemainingSeconds)}`} aria-live="off">{formatClock(phaseRemainingSeconds)}</div>
          {(pomodoro || phaseRemainingSeconds === 0) && <span className="session-phase-caption">{paused ? "Timer paused" : pomodoroGoalReached || phaseRemainingSeconds === 0 ? pomodoro && activeSession.pomodoroPhase === "complete" && pomodoroFocusTotalMs < Number(activeSession.plannedMinutes ?? 0) * 60_000 ? "Your break limit is used. Continue focusing or extend your session." : "Your planned focus time is complete. Finish whenever you’re ready." : activeSession.pomodoroPhase === "break" ? "Rest your eyes, get some water" : `${activeSession.pomodoroWorkMinutes}-minute focus cycle`}</span>}
        </div>
      </div>
      <p className="session-subline">{pomodoro ? `${Math.min(activeSession.plannedMinutes, Math.floor(pomodoroFocusTotalMs / 60_000))} of ${activeSession.plannedMinutes} focus minutes` : `${activeSession.plannedMinutes} minutes planned`} <span>·</span> you’re doing fine</p>
      {pomodoro && <p className="session-break-count" role="status">{activeSession.pomodoroBreaksTaken ?? 0} of {activeSession.pomodoroMaxBreaks ?? 2} breaks used</p>}
      <p className={`session-extension-status${blockingStatus === "active" ? " is-blocking" : ""}`} role="status"><span>{blockingCopy}</span>{shouldLinkSettings && <Link to="/settings">Check extension settings</Link>}</p>
      <p className="session-streak-status" role="status">{streakTracking === "verified" ? "This timer is linked to your account and can count toward friend streaks." : streakTracking === "checking" ? "Checking account streak tracking…" : streakTracking === "sign-in" ? "Sign in with a verified account to count this session toward friend streaks." : "This session stays on this browser and won’t count toward friend streaks."}</p>
      {!pomodoro && <div className="session-progress"><span style={{ width: `${Math.min(100, (elapsedSeconds / (activeSession.plannedMinutes * 60)) * 100)}%` }} /></div>}
      <div className="session-actions">
        <button ref={pauseButtonRef} className="pause-button" onClick={togglePause} type="button">{paused ? <Play size={15} /> : <Pause size={15} />}{paused ? "Resume" : "Pause"}</button>
        {pomodoro && activeSession.pomodoroPhase === "focus" && Number(activeSession.pomodoroBreaksTaken ?? 0) < Number(activeSession.pomodoroMaxBreaks ?? 2) && <button className="pause-button" onClick={takeBreak} type="button">Take a break</button>}
        {pomodoro && activeSession.pomodoroPhase === "break" && <button className="pause-button" onClick={finishBreakEarly} type="button"><Play size={15} />End break &amp; focus</button>}
        <button className="end-button" onClick={() => setEnding(true)} type="button"><X size={16} /> End session</button>
      </div>
      <section className="session-task-panel" aria-labelledby="session-task-title">
        <div className="session-task-heading"><div><p className="eyebrow ink-eyebrow">While you focus</p><h2 id="session-task-title">Session tasks</h2></div><span>{sessionTasks.filter((task) => task.done).length}/{sessionTasks.length}</span></div>
        <form className="session-task-add" onSubmit={(event) => { event.preventDefault(); const title = taskDraft.trim(); if (!title) return; dispatch(addSessionTask({ title })); setTaskDraft(""); }}>
          <input aria-label="Add a task for this session" maxLength={120} value={taskDraft} onChange={(event) => setTaskDraft(event.target.value)} placeholder="Add a task to finish in this session" />
          <button type="submit" aria-label="Add session task" disabled={!taskDraft.trim()}><Plus size={16} /> Add</button>
        </form>
        {sessionTasks.length > 0 && <ul className="session-task-list">{sessionTasks.map((task) => <li key={task.id}><button type="button" aria-pressed={task.done} onClick={() => dispatch(toggleSessionTask(task.id))}>{task.done ? <Check size={16} /> : <Circle size={16} />}<span className={task.done ? "is-done" : ""}>{task.title}</span></button></li>)}</ul>}
      </section>
      {checkIn && <div className="check-in-backdrop" role="presentation"><section ref={dialogRef} className="check-in-card" role="dialog" aria-modal="true" aria-labelledby="check-in-title" onKeyDown={keepDialogKeyboardTrapped}>
        <p className="eyebrow ink-eyebrow">A gentle check-in</p><h2 id="check-in-title">Still studying?</h2><p>You can keep going if you’re reading or writing notes away from the screen.</p>
        <div className="check-in-actions"><button className="check-in-primary" type="button" onClick={() => respondToCheckIn("yes")}>Yes, still here</button><button className="check-in-secondary" type="button" onClick={() => respondToCheckIn("notes")}>Writing notes</button></div>
        <button className="check-in-done" type="button" onClick={() => respondToCheckIn("done")}>I’m done for now</button>
      </section></div>}
      {ending && <div className="modal-backdrop" role="presentation"><section ref={dialogRef} className="end-modal" role="dialog" aria-modal="true" aria-labelledby="end-title" onKeyDown={keepDialogKeyboardTrapped}>
        <p className="eyebrow ink-eyebrow">Nice work</p><h2 id="end-title">How did that feel?</h2><p className="modal-intro">A quick check-in helps you find your best rhythm.</p>{pomodoro && <p className="session-break-summary">You took {activeSession.pomodoroBreaksTaken ?? 0} of {activeSession.pomodoroMaxBreaks ?? 2} allowed breaks.</p>}
        <div className="rating-row" role="radiogroup" aria-label="Focus rating">
        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" tabIndex={rating === value ? 0 : -1} aria-checked={rating === value} role="radio" className={rating === value ? "chosen" : ""} onClick={() => setRating(value)} onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowUp") { event.preventDefault(); const next = Math.min(5, value + 1); setRating(next); event.currentTarget.parentElement?.querySelectorAll("button")[next - 1]?.focus(); }
          if (event.key === "ArrowLeft" || event.key === "ArrowDown") { event.preventDefault(); const next = Math.max(1, value - 1); setRating(next); event.currentTarget.parentElement?.querySelectorAll("button")[next - 1]?.focus(); }
        }}>{value}</button>)}
        </div>
        <div className="rating-labels"><span>Scattered</span><span>In the zone</span></div>
        {incompleteTasks.length > 0 && <div className="incomplete-session-tasks"><strong>{incompleteTasks.length} task{incompleteTasks.length === 1 ? "" : "s"} left</strong><span>Add a little more focus time, or save these for later.</span><button className="secondary-action" type="button" onClick={() => { dispatch(extendSession(10)); setEnding(false); dispatch(resumeSession()); }}>Add 10 focus minutes</button></div>}
        <button className="start-button modal-save" type="button" onClick={async () => { if (incompleteTasks.length) dispatch(moveIncompleteSessionTasksToGeneral()); await closeSession(); }}><span>{incompleteTasks.length ? "Move unfinished to To-do & save" : "Save session"}</span><Check size={17} /></button>
        <button className="modal-cancel" type="button" onClick={() => setEnding(false)}>Keep studying</button>
      </section></div>}
    </main>
  );
}
