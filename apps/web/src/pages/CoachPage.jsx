import { Bot, CalendarClock, Check, Clock3, FileUp, MessageCircle, RefreshCw, Send, ShieldCheck, Sparkles, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  addCoachMessage,
  addTimetableEntry,
  clearCoachChat,
  deleteTimetableEntry,
  setDailyAvailableHours,
  setPlan,
  setAttendanceSettings,
  setScheduleConstraints,
  setTimetable,
  setTimetablePeriod,
} from "../state/appSlice.js";
import { askCoach, clearCoachConversation, generateCoachPlan, getCoachStatus, parseTimetableWithAI } from "../lib/coachApi.js";
import { buildUpcomingClasses, parseScheduleText, weekdayName } from "../lib/timetable.js";
import { getAttendanceOverview, todayKey } from "../lib/attendance.js";
import { createSection, getMySection, getSectionTimetable, joinSection, saveSectionTimetable } from "../lib/sectionApi.js";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const makeId = () => `coach-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
const timeLabel = (value) => new Date(`2000-01-01T${value}:00`).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
const dateLabel = (value) => new Date(`${value}T00:00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });

function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The selected file could not be read."));
    reader.readAsDataURL(file);
  });
}

function supportedFileMime(file) {
  const byExtension = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  };
  const extension = file.name.split(".").pop()?.toLowerCase();
  const inferred = byExtension[extension];
  return ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(file.type) ? file.type : inferred;
}

function createStudySummary(state) {
  const marksBySubject = new Map();
  for (const mark of state.marks) {
    const rows = marksBySubject.get(mark.subjectId) ?? [];
    rows.push(mark);
    marksBySubject.set(mark.subjectId, rows);
  }
  const subjects = state.subjects.map(({ id, name, examDate }) => ({ id, name, examDate: examDate ?? "" }));
  const marks = subjects.flatMap((subject) => {
    const rows = marksBySubject.get(subject.id) ?? [];
    if (!rows.length) return [];
    const averagePercent = rows.reduce((sum, mark) => sum + (Number(mark.score) / Number(mark.total)) * 100, 0) / rows.length;
    return [{ subjectName: subject.name, averagePercent: Math.round(averagePercent), resultCount: rows.length }];
  });
  const focusWindows = new Map();
  for (const session of state.sessions) {
    if (!session.focusRating || !session.startedAt) continue;
    const start = Math.floor(new Date(session.startedAt).getHours() / 2) * 2;
    const ratings = focusWindows.get(start) ?? [];
    ratings.push(Number(session.focusRating));
    focusWindows.set(start, ratings);
  }
  const bestStart = [...focusWindows.entries()]
    .filter(([, ratings]) => ratings.length >= 2)
    .map(([start, ratings]) => ({ start, average: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length }))
    .sort((left, right) => right.average - left.average)[0]?.start;
  const bestFocusWindow = bestStart === undefined ? undefined : `${String(bestStart).padStart(2, "0")}:00–${String(bestStart + 2).padStart(2, "0")}:00`;
  const attendance = getAttendanceOverview({ ...state, now: new Date() }).map((row) => ({
    subjectName: row.subjectName,
    lowPercent: row.lowPercent,
    highPercent: row.highPercent,
    requirementPercent: row.requirement === null ? null : Math.round(row.requirement * 100),
    safeBunks: row.safeBunks,
    recoveryClasses: row.recoveryClasses,
  }));
  const today = todayKey();
  const upcomingEvents = state.calendarEvents
    .filter((event) => event.date >= today)
    .sort((left, right) => left.date.localeCompare(right.date) || (left.time ?? "").localeCompare(right.time ?? ""))
    .slice(0, 40)
    .map((event) => ({
      subjectName: state.subjects.find((subject) => subject.id === event.subjectId)?.name ?? "Subject",
      title: event.title,
      type: event.type,
      date: event.date,
      time: event.time,
    }));
  return { subjects, marks, bestFocusWindow, recentSessionCount: state.sessions.length, attendance, upcomingEvents };
}

function createCoachContext(appState, consentToAi, includeStudyContext) {
  const studySummary = includeStudyContext ? createStudySummary(appState) : undefined;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return {
    consentToAi,
    timetable: appState.timetable,
    constraints: appState.scheduleConstraints,
    dailyAvailableHours: Number(appState.dailyAvailableHours),
    timezone,
    ...(studySummary ? { studySummary } : {}),
  };
}

export default function CoachPage() {
  const dispatch = useDispatch();
  const appState = useSelector((state) => state.app);
  const [coachStatus, setCoachStatus] = useState({ loading: true, configured: false });
  const [consentToAi, setConsentToAi] = useState(false);
  const [includeStudyContext, setIncludeStudyContext] = useState(false);
  const [scheduleText, setScheduleText] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [readingSchedule, setReadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [timetablePeriodDraft, setTimetablePeriodDraft] = useState(() => ({
    label: appState.timetablePeriod?.label || appState.profile.semester || "",
    startDate: appState.timetablePeriod?.startDate || appState.attendanceSettings.termStartDate || "",
    endDate: appState.timetablePeriod?.endDate || appState.attendanceSettings.termEndDate || "",
  }));
  const [parseNotes, setParseNotes] = useState([]);
  const [classForm, setClassForm] = useState({ title: "", subjectId: "", day: "1", startTime: "09:00", endTime: "10:00", location: "" });
  const [commitmentForm, setCommitmentForm] = useState({ title: "", day: "1", startTime: "17:00", endTime: "18:00" });
  const [chatDraft, setChatDraft] = useState("");
  const [chatError, setChatError] = useState("");
  const [sending, setSending] = useState(false);
  const [planHorizon, setPlanHorizon] = useState(7);
  const [planProposal, setPlanProposal] = useState(null);
  const [planError, setPlanError] = useState("");
  const [planning, setPlanning] = useState(false);
  const [section, setSection] = useState(null);
  const [sectionForm, setSectionForm] = useState({ college: appState.profile.college ?? "", branch: appState.profile.branch ?? "", semester: appState.profile.semester ?? "", name: "" });
  const [joinCode, setJoinCode] = useState("");
  const [sectionBusy, setSectionBusy] = useState(false);
  const [sectionMessage, setSectionMessage] = useState("");
  const [sectionError, setSectionError] = useState("");
  const chatEndRef = useRef(null);
  const upcoming = useMemo(() => buildUpcomingClasses(appState.timetable, 7), [appState.timetable]);
  const subjectNames = useMemo(() => Object.fromEntries(appState.subjects.map((subject) => [subject.id, subject.name])), [appState.subjects]);
  const constraints = appState.scheduleConstraints;
  const providerLabel = coachStatus.provider === "gemini" ? "Gemini" : coachStatus.provider === "openai" ? "OpenAI" : "configured AI provider";

  useEffect(() => {
    let active = true;
    void getCoachStatus()
      .then((status) => { if (active) setCoachStatus({ loading: false, ...status }); })
      .catch(() => { if (active) setCoachStatus({ loading: false, configured: false, unavailable: true }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getMySection().then((result) => { if (active) setSection(result.section); }).catch((error) => { if (active) setSectionError(error.message); });
    return () => { active = false; };
  }, []);

  const handleSectionAction = async (action) => {
    setSectionBusy(true);
    setSectionError("");
    setSectionMessage("");
    try {
      const result = await action();
      if (result?.section) setSection(result.section);
      if (result?.message) setSectionMessage(result.message);
    } catch (error) {
      setSectionError(error.message);
    } finally {
      setSectionBusy(false);
    }
  };

  const publishTimetable = () => handleSectionAction(async () => {
    if (!section) throw new Error("Create or join a section first.");
    const slots = appState.timetable.map((entry) => ({ subjectName: entry.title, dayOfWeek: entry.daysOfWeek?.[0] ?? 0, startTime: entry.startTime, endTime: entry.endTime, type: "lecture", room: entry.location ?? "" }));
    await saveSectionTimetable(section.id, slots);
    return { message: "Your reviewed timetable is shared with section members." };
  });

  const copySectionTimetable = () => handleSectionAction(async () => {
    if (!section) throw new Error("Create or join a section first.");
    const result = await getSectionTimetable(section.id);
    if (!result.slots.length) throw new Error("Your section has no shared timetable yet.");
    const timetable = result.slots.map((slot) => {
      const subject = appState.subjects.find((item) => item.name.trim().toLocaleLowerCase() === slot.subjectName.trim().toLocaleLowerCase());
      return { id: makeId(), title: slot.subjectName, subjectId: subject?.id ?? "", daysOfWeek: [slot.dayOfWeek], startTime: slot.startTime, endTime: slot.endTime, location: slot.room };
    });
    dispatch(setTimetable(timetable));
    return { message: `Copied ${timetable.length} classes. Review the days and times below.` };
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [appState.coachMessages, sending]);

  const updateConstraints = (changes) => dispatch(setScheduleConstraints(changes));

  const saveTimetablePeriod = (event) => {
    event.preventDefault();
    if (timetablePeriodDraft.startDate && timetablePeriodDraft.endDate && timetablePeriodDraft.startDate >= timetablePeriodDraft.endDate) {
      setScheduleError("The term end date must be after the start date.");
      return;
    }
    dispatch(setTimetablePeriod(timetablePeriodDraft));
    dispatch(setAttendanceSettings({ termStartDate: timetablePeriodDraft.startDate, termEndDate: timetablePeriodDraft.endDate }));
    setScheduleError("");
    setScheduleNotice("Term details saved. Import a new timetable below when your schedule changes.");
  };

  const importSchedule = async (event) => {
    event.preventDefault();
    if (timetablePeriodDraft.startDate && timetablePeriodDraft.endDate && timetablePeriodDraft.startDate >= timetablePeriodDraft.endDate) {
      setScheduleError("The term end date must be after the start date.");
      return;
    }
    const form = event.currentTarget;
    setScheduleError("");
    setScheduleNotice("");
    setParseNotes([]);
    setReadingSchedule(true);
    try {
      let text = scheduleText.trim();
      const textFile = selectedFile && /\.(?:txt|csv)$/i.test(selectedFile.name);
      if (textFile) {
        text = await selectedFile.text();
      }
      let entries = text && (!selectedFile || textFile) ? parseScheduleText(text) : [];
      let notes = [];
      let source = "on this device";

      if (!entries.length) {
        if (!consentToAi) throw new Error(`For AI reading, first agree to send this file or timetable text to ${providerLabel}. CSV and simple text timetables can be parsed on this device.`);
        if (!coachStatus.configured) throw new Error(`AI reading is not configured yet. Add the ${providerLabel} API key in the project’s local .env file, or use a CSV/text timetable with day, start, end, and class columns.`);
        let file;
        if (selectedFile && !textFile) {
          const mimeType = supportedFileMime(selectedFile);
          if (!mimeType) throw new Error("Choose a PDF, PNG, JPG, or WebP timetable image.");
          const dataUrl = await toDataUrl(selectedFile);
          file = { name: selectedFile.name, mimeType, dataUrl: dataUrl.replace(/^data:[^;]+;base64,/, `data:${mimeType};base64,`) };
        }
        const result = await parseTimetableWithAI({ consentToAi: true, ...(text ? { timetableText: text } : {}), ...(file ? { file } : {}) });
        entries = result.entries;
        notes = result.notes;
        source = "with the AI reader";
      }
      if (!entries.length) throw new Error("I could not find class rows. Use columns for day, start, end, subject, and location, or add classes below.");

      const previousPeriod = appState.timetablePeriod?.label || appState.profile.semester || "current term";
      if (appState.timetable.length && !window.confirm(`Replace the ${appState.timetable.length} classes saved for ${previousPeriod} with these ${entries.length} classes for ${timetablePeriodDraft.label || "the updated term"}? Past study records stay saved. Continue?`)) return;
      dispatch(setTimetable(entries.map((entry) => {
        const matchingSubject = appState.subjects.find((subject) => subject.name.trim().toLocaleLowerCase() === entry.title.trim().toLocaleLowerCase());
        return { ...entry, subjectId: entry.subjectId || matchingSubject?.id || "", id: entry.id || makeId() };
      })));
      dispatch(setTimetablePeriod({ ...timetablePeriodDraft, label: timetablePeriodDraft.label || appState.profile.semester || "Current term" }));
      dispatch(setAttendanceSettings({ termStartDate: timetablePeriodDraft.startDate, termEndDate: timetablePeriodDraft.endDate }));
      setParseNotes(notes);
      setScheduleNotice(`${entries.length} ${entries.length === 1 ? "class was" : "classes were"} read ${source}. Check the days and times below.`);
      setSelectedFile(null);
      setScheduleText("");
      form.reset();
    } catch (error) {
      setScheduleError(error.message);
    } finally {
      setReadingSchedule(false);
    }
  };

  const addManualClass = (event) => {
    event.preventDefault();
    dispatch(addTimetableEntry({
      title: classForm.title.trim(),
      subjectId: classForm.subjectId,
      daysOfWeek: [Number(classForm.day)],
      startTime: classForm.startTime,
      endTime: classForm.endTime,
      location: classForm.location.trim(),
    }));
    setClassForm({ ...classForm, title: "", location: "" });
  };

  const addCommitment = (event) => {
    event.preventDefault();
    const current = constraints.fixedCommitments ?? [];
    updateConstraints({ fixedCommitments: [...current, {
      id: makeId(),
      title: commitmentForm.title.trim(),
      daysOfWeek: [Number(commitmentForm.day)],
      startTime: commitmentForm.startTime,
      endTime: commitmentForm.endTime,
      location: "",
    }] });
    setCommitmentForm({ ...commitmentForm, title: "" });
  };

  const sendMessage = async (event, suggestedMessage) => {
    event?.preventDefault();
    const message = (suggestedMessage ?? chatDraft).trim();
    setChatError("");
    if (!message) return;
    if (!consentToAi) {
      setChatError("Check the AI data-sharing box above before sending a question.");
      return;
    }
    if (!coachStatus.configured) {
      setChatError("The AI coach needs a Gemini or OpenAI API configuration in the project’s .env file. Your question has not been sent.");
      return;
    }
    setSending(true);
    dispatch(addCoachMessage({ id: makeId(), role: "user", content: message, createdAt: Date.now() }));
    if (!suggestedMessage) setChatDraft("");
    try {
      const context = createCoachContext(appState, true, includeStudyContext);
      const result = await askCoach({
        ...context,
        message,
        history: appState.coachMessages.slice(-8).map(({ role, content }) => ({ role, content })),
      });
      dispatch(addCoachMessage({ id: makeId(), role: "assistant", content: result.reply, createdAt: Date.now() }));
    } catch (error) {
      setChatError(error.message);
    } finally {
      setSending(false);
    }
  };

  const makePlan = async () => {
    setPlanError("");
    setPlanProposal(null);
    if (!consentToAi) {
      setPlanError("Check the AI data-sharing box above before generating a plan.");
      return;
    }
    if (!coachStatus.configured) {
      setPlanError("Plan generation needs a local OpenAI API configuration in the project’s .env file. The existing rule-based Plan page still works without AI.");
      return;
    }
    if (!appState.subjects.length) {
      setPlanError("Add at least one subject before asking the coach to plan study blocks.");
      return;
    }
    setPlanning(true);
    try {
      const context = createCoachContext(appState, true, includeStudyContext);
      const result = await generateCoachPlan({ ...context, horizonDays: planHorizon, subjects: context.studySummary?.subjects ?? appState.subjects.map(({ id, name, examDate }) => ({ id, name, examDate: examDate ?? "" })) });
      setPlanProposal(result);
    } catch (error) {
      setPlanError(error.message);
    } finally {
      setPlanning(false);
    }
  };

  const applyPlan = () => {
    if (!planProposal?.tasks?.length) return;
    const tasks = planProposal.tasks.map((task, index) => ({
      id: makeId(),
      date: task.date,
      time: task.time,
      subjectId: task.subjectId,
      title: task.title,
      kind: task.kind,
      minutes: task.minutes,
      done: false,
      next: index === 0,
    }));
    dispatch(setPlan({ tasks, generatedAt: Date.now(), horizonDays: planHorizon }));
    setPlanProposal(null);
    setPlanError("");
  };

  const upcomingCount = upcoming.length;
  const statusLabel = coachStatus.loading ? "Checking coach" : coachStatus.unavailable ? "API unavailable" : coachStatus.configured ? "AI coach ready" : "AI setup needed";

  return (
    <main className="content-page coach-page">
      <header className="content-intro coach-intro">
        <div><p className="eyebrow">Your timetable and study coach</p><h1>Make a week that fits.</h1><p>Add classes and real-life commitments. StudyLoop can show what’s coming up, then help you adjust study time around the week you actually have.</p></div>
        <span className={`coach-status${coachStatus.configured ? " coach-status-ready" : ""}`}><Bot size={16} />{statusLabel}</span>
      </header>

      <aside className="coach-privacy-note">
        <ShieldCheck size={17} />
        <p><strong>Your timetable stays local unless you choose AI.</strong><span>CSV and simple text schedules are read in this browser. AI questions, PDF/image timetables, your timetable, availability, and any separately opted-in study summary (which may include attendance ranges and assessment dates) are sent to the configured {providerLabel} service only when you check the box and submit. API usage may incur charges under the configured account. StudyLoop keeps chat history in this browser. Gemini also stores a separate conversation thread with Google so it can remember earlier turns; clearing chat starts a new thread in StudyLoop.</span></p>
      </aside>

      <label className="coach-ai-consent"><input type="checkbox" checked={consentToAi} onChange={(event) => setConsentToAi(event.target.checked)} /><span>I understand and agree that a request I submit to the AI reader or coach will send the relevant timetable, question, and availability details to {providerLabel}, and may incur API charges.</span></label>
      <label className="coach-context-consent"><input type="checkbox" checked={includeStudyContext} onChange={(event) => setIncludeStudyContext(event.target.checked)} /><span>Also include exam dates, average marks, attendance ranges and targets, missed-class/recovery guidance, upcoming assessment titles and dates, session count, and my best-rated focus window.</span></label>

      <div className="coach-layout">
        <div className="coach-column">
          <section className="editor-panel coach-card" aria-labelledby="section-sharing-heading">
            <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">Phase 7 · Section timetable</p><h2 id="section-sharing-heading">Share classes with your section</h2></div><CalendarClock size={20} aria-hidden="true" /></div>
            {section ? <><p className="coach-hint"><strong>{section.college} · {section.branch} · Semester {section.semester} · Section {section.name}</strong></p><p className="coach-hint">Invite code <code>{section.joinCode}</code> · {section.memberCount} member{section.memberCount === 1 ? "" : "s"}</p><div className="section-actions"><button className="secondary-action" type="button" disabled={sectionBusy || !appState.timetable.length} onClick={publishTimetable}>Share my reviewed timetable</button><button className="secondary-action" type="button" disabled={sectionBusy} onClick={copySectionTimetable}>Copy section timetable</button></div></> : <>
              <p className="coach-hint">Create a section and share its 10-character invite code, or join a classmate’s section. Section sharing requires a signed-in local account and MongoDB.</p>
              <form className="section-create-form" onSubmit={(event) => { event.preventDefault(); void handleSectionAction(async () => { const result = await createSection(sectionForm); return { section: result.section, message: "Section created. Share its invite code with classmates." }; }); }}>
                <div className="coach-inline-fields"><label className="form-field"><span>College</span><input required maxLength={100} value={sectionForm.college} onChange={(event) => setSectionForm({ ...sectionForm, college: event.target.value })} /></label><label className="form-field"><span>Branch</span><input required maxLength={80} value={sectionForm.branch} onChange={(event) => setSectionForm({ ...sectionForm, branch: event.target.value })} /></label></div>
                <div className="coach-inline-fields"><label className="form-field"><span>Semester</span><input required maxLength={12} value={sectionForm.semester} onChange={(event) => setSectionForm({ ...sectionForm, semester: event.target.value })} /></label><label className="form-field"><span>Section name</span><input required maxLength={40} value={sectionForm.name} onChange={(event) => setSectionForm({ ...sectionForm, name: event.target.value })} placeholder="A" /></label></div>
                <button className="secondary-action" type="submit" disabled={sectionBusy}>Create section</button>
              </form>
              <form className="section-join-form" onSubmit={(event) => { event.preventDefault(); void handleSectionAction(async () => { const result = await joinSection(joinCode); return { section: result.section, message: "Joined section. You can now copy its timetable." }; }); }}><label className="form-field"><span>Join with invite code</span><input required minLength={10} maxLength={10} value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder="10-character code" /></label><button className="secondary-action" type="submit" disabled={sectionBusy}>Join section</button></form>
            </>}
            {sectionError && <p className="form-error" role="alert">{sectionError}</p>}{sectionMessage && <p className="coach-success" role="status">{sectionMessage}</p>}
          </section>
          <section className="editor-panel coach-card" aria-labelledby="timetable-import-heading">
            <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">01 · Your classes</p><h2 id="timetable-import-heading">Add a weekly timetable</h2></div><CalendarClock size={20} aria-hidden="true" /></div>
            <form className="timetable-period-form" onSubmit={saveTimetablePeriod}>
              <div><p className="eyebrow ink-eyebrow">Current term</p><p className="coach-hint">Name the semester or school term. When a new timetable is ready, importing it will ask before replacing these classes.</p></div>
              <label className="form-field"><span>Term name</span><input maxLength={80} value={timetablePeriodDraft.label} onChange={(event) => setTimetablePeriodDraft((current) => ({ ...current, label: event.target.value }))} placeholder="e.g. Semester 2 · 2026" /></label>
              <div className="coach-inline-fields"><label className="form-field"><span>Starts</span><input type="date" value={timetablePeriodDraft.startDate} onChange={(event) => setTimetablePeriodDraft((current) => ({ ...current, startDate: event.target.value }))} /></label><label className="form-field"><span>Ends</span><input type="date" value={timetablePeriodDraft.endDate} onChange={(event) => setTimetablePeriodDraft((current) => ({ ...current, endDate: event.target.value }))} /></label></div>
              <button className="secondary-action" type="submit">Save term details</button>
            </form>
            <form className="coach-import-form" onSubmit={importSchedule}>
              <label className="coach-file-picker"><FileUp size={17} /><span>{selectedFile ? selectedFile.name : "Choose a timetable file"}</span><input type="file" accept=".csv,.txt,.pdf,.png,.jpg,.jpeg,.webp,text/plain,text/csv,application/pdf,image/png,image/jpeg,image/webp" onChange={(event) => { setSelectedFile(event.target.files?.[0] ?? null); setScheduleError(""); setScheduleNotice(""); }} /></label>
              <p className="coach-hint">CSV/TXT parse on this device. PDF, PNG, JPG, and WebP use the AI reader. Files must be under 2 MB.</p>
              <label className="form-field"><span>Or paste a schedule</span><textarea rows={4} maxLength={25_000} value={scheduleText} onChange={(event) => setScheduleText(event.target.value)} placeholder={'Monday, 09:00, 10:00, DBMS, Room 204\nWednesday, 11:00, 12:30, Mathematics'} /></label>
              <button className="primary-action coach-import-button" type="submit" disabled={readingSchedule || (!selectedFile && !scheduleText.trim())}>{readingSchedule ? "Reading timetable…" : <><Upload size={15} />Read timetable</>}</button>
            </form>
            {scheduleError && <p className="coach-error" role="alert">{scheduleError}</p>}
            {scheduleNotice && <p className="coach-success" role="status">{scheduleNotice}</p>}
            {parseNotes.length > 0 && <ul className="coach-parse-notes">{parseNotes.map((note, index) => <li key={`${note}-${index}`}>{note}</li>)}</ul>}
          </section>

          <section className="coach-card upcoming-card" aria-labelledby="upcoming-heading">
            <div className="coach-section-heading"><div><p className="eyebrow">Next seven days</p><h2 id="upcoming-heading">Classes coming up</h2></div><span className="coach-count">{upcomingCount}</span></div>
            {upcoming.length ? <ol className="upcoming-list">{upcoming.map((item, index) => <li key={`${item.id}-${item.dateKey}-${index}`}><span className="upcoming-date">{item.dayLabel}<small>{dateLabel(item.dateKey)}</small></span><span className="upcoming-time">{timeLabel(item.startTime)}<small>to {timeLabel(item.endTime)}</small></span><span className="upcoming-copy"><strong>{item.title}</strong><small>{item.location || weekdayName(item.daysOfWeek[0])}</small></span></li>)}</ol> : <div className="coach-empty"><CalendarClock size={20} /><h3>Your next classes will appear here</h3><p>Import a weekly timetable or add a class below.</p></div>}
          </section>

          <section className="coach-card saved-classes-card" aria-labelledby="saved-classes-heading">
            <div className="coach-section-heading"><div><p className="eyebrow">Saved weekly classes</p><h2 id="saved-classes-heading">Review the schedule</h2></div><span className="coach-count">{appState.timetable.length}</span></div>
            {appState.timetable.length ? <ul className="saved-class-list">{appState.timetable.map((entry) => <li key={entry.id}><span className="saved-class-marker" /><div><strong>{entry.title}</strong><small>{entry.daysOfWeek.map(weekdayName).join(" · ")} · {timeLabel(entry.startTime)}–{timeLabel(entry.endTime)}{entry.location ? ` · ${entry.location}` : ""}</small></div><button type="button" className="icon-action danger-action" onClick={() => dispatch(deleteTimetableEntry(entry.id))} aria-label={`Remove ${entry.title}`}><Trash2 size={14} /></button></li>)}</ul> : <p className="coach-hint">No classes saved yet.</p>}
            <form className="coach-manual-class" onSubmit={addManualClass}>
              <p className="eyebrow">Add one class</p>
              <label className="form-field"><span>Class or subject</span><input value={classForm.title} onChange={(event) => setClassForm({ ...classForm, title: event.target.value })} maxLength={120} required placeholder="e.g. Data Structures" /></label>
              <label className="form-field"><span>Link to subject (optional)</span><select value={classForm.subjectId} onChange={(event) => setClassForm({ ...classForm, subjectId: event.target.value })}><option value="">Choose later on Attendance</option>{appState.subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
              <div className="coach-inline-fields"><label className="form-field"><span>Day</span><select value={classForm.day} onChange={(event) => setClassForm({ ...classForm, day: event.target.value })}>{days.map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label><label className="form-field"><span>Room (optional)</span><input value={classForm.location} onChange={(event) => setClassForm({ ...classForm, location: event.target.value })} maxLength={120} placeholder="Room 204" /></label></div>
              <div className="coach-inline-fields"><label className="form-field"><span>Starts</span><input type="time" value={classForm.startTime} onChange={(event) => setClassForm({ ...classForm, startTime: event.target.value })} required /></label><label className="form-field"><span>Ends</span><input type="time" value={classForm.endTime} onChange={(event) => setClassForm({ ...classForm, endTime: event.target.value })} min={classForm.startTime} required /></label></div>
              <button className="secondary-action" type="submit">Add class</button>
            </form>
          </section>
        </div>

        <div className="coach-column">
          <section className="coach-card availability-card" aria-labelledby="availability-heading">
            <div className="coach-section-heading"><div><p className="eyebrow">02 · Your real week</p><h2 id="availability-heading">Set your constraints</h2></div><Clock3 size={18} /></div>
            <p className="coach-hint">These stay in this browser. The coach uses them only when you choose to send a request.</p>
            <div className="coach-inline-fields"><label className="form-field"><span>Study hours per day</span><select value={appState.dailyAvailableHours} onChange={(event) => dispatch(setDailyAvailableHours(event.target.value))}>{Array.from({ length: 23 }, (_, index) => (index + 2) / 2).map((hours) => <option value={hours} key={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}</select></label><label className="form-field"><span>Break between blocks</span><select value={constraints.breakMinutes} onChange={(event) => updateConstraints({ breakMinutes: Number(event.target.value) })}>{[0, 5, 10, 15, 20, 30].map((minutes) => <option value={minutes} key={minutes}>{minutes} min</option>)}</select></label></div>
            <div className="coach-inline-fields"><label className="form-field"><span>Prefer to start</span><input type="time" value={constraints.preferredStartTime} onChange={(event) => updateConstraints({ preferredStartTime: event.target.value })} /></label><label className="form-field"><span>Prefer to finish</span><input type="time" value={constraints.preferredEndTime} onChange={(event) => updateConstraints({ preferredEndTime: event.target.value })} min={constraints.preferredStartTime} /></label></div>
            <label className="form-field"><span>Commute buffer around commitments</span><select value={constraints.commuteBufferMinutes} onChange={(event) => updateConstraints({ commuteBufferMinutes: Number(event.target.value) })}>{[0, 10, 20, 30, 45, 60, 90].map((minutes) => <option value={minutes} key={minutes}>{minutes} minutes</option>)}</select></label>
            <label className="form-field"><span>Other circumstances</span><textarea rows={3} maxLength={2_000} value={constraints.personalNotes} onChange={(event) => updateConstraints({ personalNotes: event.target.value })} placeholder="Work shifts, family duties, energy levels, days you need off…" /></label>

            <div className="commitments-block"><div className="commitments-heading"><p className="eyebrow">Fixed weekly commitments</p><span>{constraints.fixedCommitments.length}</span></div>
              {constraints.fixedCommitments.length > 0 && <ul className="commitment-list">{constraints.fixedCommitments.map((item) => <li key={item.id}><span>{weekdayName(item.daysOfWeek[0])} · {timeLabel(item.startTime)}–{timeLabel(item.endTime)}</span><strong>{item.title}</strong><button type="button" className="icon-action danger-action" onClick={() => updateConstraints({ fixedCommitments: constraints.fixedCommitments.filter((entry) => entry.id !== item.id) })} aria-label={`Remove ${item.title}`}><Trash2 size={13} /></button></li>)}</ul>}
              <form className="coach-commitment-form" onSubmit={addCommitment}>
                <label className="form-field"><span>Commitment</span><input value={commitmentForm.title} onChange={(event) => setCommitmentForm({ ...commitmentForm, title: event.target.value })} maxLength={120} required placeholder="Work, commute, club…" /></label>
                <div className="coach-inline-fields"><label className="form-field"><span>Day</span><select value={commitmentForm.day} onChange={(event) => setCommitmentForm({ ...commitmentForm, day: event.target.value })}>{days.map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label><label className="form-field"><span>Starts</span><input type="time" value={commitmentForm.startTime} onChange={(event) => setCommitmentForm({ ...commitmentForm, startTime: event.target.value })} required /></label><label className="form-field"><span>Ends</span><input type="time" min={commitmentForm.startTime} value={commitmentForm.endTime} onChange={(event) => setCommitmentForm({ ...commitmentForm, endTime: event.target.value })} required /></label></div>
                <button className="secondary-action" type="submit">Add commitment</button>
              </form>
            </div>
          </section>

          <section className="coach-card chat-card" aria-labelledby="coach-chat-heading">
            <div className="coach-section-heading"><div><p className="eyebrow">03 · Ask for an adjustment</p><h2 id="coach-chat-heading">StudyLoop coach</h2></div><MessageCircle size={19} /></div>
            <p className="coach-hint">Ask about upcoming classes, a difficult week, or a plan that needs to change. The coach won’t change your schedule until you choose a proposed plan. AI chat requires a verified StudyLoop account; each account has its own saved Gemini conversation.</p>
            {!coachStatus.configured && <div className="coach-setup-message"><Sparkles size={16} /><p><strong>AI setup needed</strong><span>Text and CSV import work locally. To turn on chat and image/PDF reading, set <code>LLM_PROVIDER=gemini</code> or <code>LLM_PROVIDER=openai</code>, <code>LLM_MODEL</code>, and the matching API key in the project’s local <code>.env</code> file, then restart the API. Keep the key out of browser settings.</span></p></div>}
            <div className="coach-suggestions" aria-label="Suggested questions">
              {["What classes do I have tomorrow?", "Plan study around my busiest class day.", "I missed yesterday. Help me adjust without overloading today."].map((prompt) => <button type="button" key={prompt} disabled={!coachStatus.configured || sending} onClick={(event) => void sendMessage(event, prompt)}>{prompt}</button>)}
            </div>
            <div className="coach-chat-log" aria-live="polite" aria-label="Coach conversation">
              {appState.coachMessages.length ? appState.coachMessages.map((message) => <article className={`coach-message coach-message-${message.role}`} key={message.id}><span>{message.role === "assistant" ? "StudyLoop" : "You"}</span><p>{message.content}</p></article>) : <div className="coach-chat-empty"><Bot size={23} /><p>Your timetable-aware coach is ready when AI is configured.</p></div>}
              {sending && <p className="coach-thinking" role="status">Thinking through your week…</p>}
              <div ref={chatEndRef} />
            </div>
            {chatError && <p className="coach-error" role="alert">{chatError}</p>}
            <form className="coach-chat-form" onSubmit={(event) => void sendMessage(event)}>
              <label className="sr-only" htmlFor="coach-message">Your question</label>
              <textarea id="coach-message" rows={2} maxLength={1_500} value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} placeholder="Tell me what changed this week…" disabled={!coachStatus.configured || sending} />
              <button className="primary-action" type="submit" disabled={!coachStatus.configured || sending || !chatDraft.trim()} aria-label="Send question">{sending ? "Sending…" : <><Send size={15} />Ask coach</>}</button>
            </form>
            <div className="coach-chat-footer"><span>Chat history is separated by StudyLoop account. Gemini stores the linked thread with Google.</span><button type="button" className="quiet-action" onClick={async () => { try { await clearCoachConversation(); dispatch(clearCoachChat()); setChatError(""); } catch (error) { setChatError(error.message); } }} disabled={!appState.coachMessages.length}><Trash2 size={13} />Clear chat</button></div>
          </section>

          <section className="coach-card plan-builder" aria-labelledby="plan-builder-heading">
            <div className="coach-section-heading"><div><p className="eyebrow">04 · Make a plan</p><h2 id="plan-builder-heading">Build around this timetable</h2></div><Sparkles size={18} /></div>
            <p className="coach-hint">StudyLoop proposes blocks around classes, fixed commitments, exams, your time window, and breaks. Review it before applying it to your Plan page.</p>
            <div className="coach-plan-controls"><label className="form-field"><span>Plan length</span><select value={planHorizon} onChange={(event) => setPlanHorizon(Number(event.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option></select></label><button className="primary-action" type="button" onClick={() => void makePlan()} disabled={planning}>{planning ? "Building plan…" : <><RefreshCw size={15} />Generate adjusted plan</>}</button></div>
            {planError && <p className="coach-error" role="alert">{planError}</p>}
            {planProposal && <div className="coach-plan-proposal"><p>{planProposal.summary}</p>{planProposal.tasks.length ? <ol>{planProposal.tasks.map((task, index) => <li key={`${task.date}-${task.time}-${index}`}><span>{dateLabel(task.date)} · {timeLabel(task.time)}</span><strong>{subjectNames[task.subjectId] ?? planProposal.subjectNames?.[task.subjectId] ?? "Subject"}: {task.title}</strong><small>{task.minutes} min · {task.why}</small></li>)}</ol> : <p className="coach-hint">The coach did not suggest study blocks. Add subjects and exam dates, then try again.</p>}{planProposal.tasks.length > 0 && <button className="secondary-action coach-apply-plan" type="button" onClick={applyPlan}><Check size={15} />Use this plan on the Plan page</button>}</div>}
            <p className="coach-plan-local-note">Without AI setup, the existing Plan page can still generate its transparent local schedule.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
