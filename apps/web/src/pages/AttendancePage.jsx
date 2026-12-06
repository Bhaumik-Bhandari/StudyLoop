import { ArrowUpRight, CalendarCheck, CalendarPlus, Check, ChevronLeft, ChevronRight, CircleHelp, ClipboardCheck, Clock3, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { getAttendanceOverview, getRecentSubjectOccurrences, listClassOccurrences, todayKey } from "../lib/attendance.js";
import {
  addCalendarEvent,
  deleteCalendarEvent,
  setAttendanceAnchor,
  setAttendanceRecord,
  setAttendanceRequirement,
  setAttendanceSettings,
  setDayCheckIn,
  updateCalendarEvent,
  updateTimetableEntry,
} from "../state/appSlice.js";

const createBlankEvent = (date = todayKey(), subjectId = "") => ({ id: "", subjectId, title: "", type: "quiz", date, time: "", topics: "" });
const eventTypes = [
  ["quiz", "Quiz"],
  ["test", "Test / exam"],
  ["assignment", "Assignment"],
  ["lab_submission", "Lab submission"],
];
const attendanceChoices = [
  ["unconfirmed", "Unconfirmed"],
  ["present", "Here"],
  ["absent", "Missed"],
  ["excused", "Excused"],
  ["class_not_held", "Not held"],
];
const requirementChoices = [0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1];
const niceDate = (value, options = { weekday: "long", month: "long", day: "numeric" }) => new Date(`${value}T12:00:00`).toLocaleDateString("en", options);
const niceTime = (value) => new Date(`2000-01-01T${value}:00`).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });

export default function AttendancePage() {
  const dispatch = useDispatch();
  const app = useSelector((state) => state.app);
  const schoolMode = app.profile.institutionType === "school";
  const [now, setNow] = useState(() => new Date());
  const today = todayKey(now);
  const previousToday = useRef(today);
  const [selectedDate, setSelectedDate] = useState(today);
  const [showNeedsReview, setShowNeedsReview] = useState(false);
  const [selectedEstimateSubject, setSelectedEstimateSubject] = useState(() => app.subjects[0]?.id ?? "");
  const [termDraft, setTermDraft] = useState(app.attendanceSettings);
  const [termError, setTermError] = useState("");
  const [anchorErrors, setAnchorErrors] = useState({});
  const [eventForm, setEventForm] = useState(() => createBlankEvent(today, app.subjects[0]?.id ?? ""));
  const [eventError, setEventError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const lastToday = previousToday.current;
    setSelectedDate((current) => current === lastToday ? today : current);
    previousToday.current = today;
  }, [today]);

  const overview = useMemo(() => getAttendanceOverview({ ...app, now }), [
    app.subjects,
    app.timetable,
    app.attendanceRecords,
    app.attendanceAnchors,
    app.attendanceRequirements,
    app.attendanceSettings,
    now,
  ]);
  const activeEstimateSubject = overview.find((row) => row.subjectId === selectedEstimateSubject) ?? overview[0];
  const dayClasses = useMemo(() => listClassOccurrences(app.timetable, selectedDate, selectedDate), [app.timetable, selectedDate]);
  const recordMap = useMemo(() => new Map(app.attendanceRecords.map((record) => [`${record.slotId}:${record.date}`, record])), [app.attendanceRecords]);
  const linkedSubject = (slot) => app.subjects.find((subject) => subject.id === slot.subjectId)
    ?? app.subjects.find((subject) => subject.name.trim().toLocaleLowerCase() === slot.title.trim().toLocaleLowerCase());
  const reviewableClasses = dayClasses.filter((item) => item.date < today || (item.date === today && item.endMinute <= now.getHours() * 60 + now.getMinutes()));
  const needsReviewClasses = reviewableClasses.filter((item) => {
    const slot = app.timetable.find((entry) => entry.id === item.slotId);
    const subject = slot && linkedSubject(slot);
    const state = recordMap.get(item.id)?.state;
    return !subject || !state || state === "unconfirmed";
  });
  const reviewedCount = reviewableClasses.length - needsReviewClasses.length;
  const visibleDayClasses = showNeedsReview ? needsReviewClasses : dayClasses;
  const events = useMemo(() => [...app.calendarEvents]
    .filter((event) => event.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "23:59").localeCompare(b.time ?? "23:59")), [app.calendarEvents, today]);
  const dailyReview = app.dayCheckIns.find((entry) => entry.date === today)?.answer ?? "";

  const shiftReviewDate = (amount) => {
    const date = new Date(`${selectedDate}T12:00:00`);
    date.setDate(date.getDate() + amount);
    setSelectedDate(todayKey(date));
  };

  const recordClass = (occurrence, state) => {
    const slot = app.timetable.find((entry) => entry.id === occurrence.slotId);
    const subject = slot && linkedSubject(slot);
    if (!slot || !subject) return;
    dispatch(setAttendanceRecord({
      id: `${occurrence.slotId}-${occurrence.date}`,
      slotId: occurrence.slotId,
      subjectId: subject.id,
      date: occurrence.date,
      state,
      source: "review",
      finalizedByUser: true,
    }));
    setSavedNotice(`Attendance for ${occurrence.title} on ${niceDate(occurrence.date)} was updated.`);
  };

  const saveTerm = (event) => {
    event.preventDefault();
    if (termDraft.termStartDate && termDraft.termEndDate && termDraft.termStartDate >= termDraft.termEndDate) {
      setTermError("Choose an end date after the semester start date.");
      return;
    }
    dispatch(setAttendanceSettings(termDraft));
    setTermError("");
    setSavedNotice("Semester dates saved.");
  };

  const saveAnchor = (event, subjectId) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const asOfDate = String(form.get("asOfDate") ?? "");
    const attended = Number(form.get("attended"));
    const held = Number(form.get("held"));
    if (!asOfDate || asOfDate > today || !Number.isInteger(attended) || !Number.isInteger(held) || held < 1 || attended < 0 || attended > held) {
      setAnchorErrors((current) => ({ ...current, [subjectId]: "Use a portal date up to today, and make sure attended classes do not exceed classes held." }));
      return;
    }
    dispatch(setAttendanceAnchor({ subjectId, anchor: { subjectId, asOfDate, attended, held } }));
    setAnchorErrors((current) => ({ ...current, [subjectId]: "" }));
    setSavedNotice("Official attendance baseline saved. Estimates now count only classes after that date.");
  };

  const saveEvent = (event) => {
    event.preventDefault();
    if (!eventForm.subjectId || !eventForm.title.trim() || !eventForm.date) {
      setEventError("Choose a subject, title, and due date.");
      return;
    }
    const nextEvent = { ...eventForm, title: eventForm.title.trim(), time: eventForm.time || undefined, topics: eventForm.topics.trim() };
    if (eventForm.id) dispatch(updateCalendarEvent(nextEvent));
    else dispatch(addCalendarEvent(nextEvent));
    setEventForm(createBlankEvent(today, app.subjects[0]?.id ?? ""));
    setEventError("");
    setSavedNotice(eventForm.id ? "Assessment updated." : "Assessment added to your personal calendar.");
  };

  return (
    <main className="content-page attendance-page">
      <header className="content-intro attendance-intro">
        <div><p className="eyebrow">Your classes, your records</p><h1>{schoolMode ? "A clear record of your classes." : "Attendance without the guesswork."}</h1><p>{schoolMode ? "Keep a private class record and see uncertainty clearly. School profiles do not use the college safe-bunk or 75% target." : "Keep a private class record, anchor it to your college portal, and plan around upcoming quizzes and assignments."}</p></div>
        <Link className="attendance-coach-link" to="/coach"><CalendarCheck size={16} /> Review timetable <ArrowUpRight size={14} /></Link>
      </header>

      <aside className="attendance-privacy-note"><ShieldCheck size={18} /><p><strong>Private by default. No location tracking.</strong><span>Attendance is unconfirmed until you review it. Forgetting your phone or missing a location signal must never mark you absent automatically; an unconfirmed class stays uncertain until you confirm it. The website cannot check location in the background. Your answers take precedence, and attendance is never shown to friends.</span></p></aside>
      {savedNotice && <p className="attendance-saved-note" role="status">{savedNotice}</p>}

      <div className="attendance-layout">
        <div className="attendance-main-column">
          <section className="attendance-panel attendance-today-panel" aria-labelledby="attendance-day-heading">
            <div className="attendance-panel-heading"><div><p className="eyebrow ink-eyebrow">Class review</p><h2 id="attendance-day-heading">Mark what happened</h2></div><ClipboardCheck size={20} /></div>
            <div className="attendance-day-tools">
              <div className="attendance-date-navigation" aria-label="Choose a class date">
                <button className="attendance-day-step" type="button" aria-label="Previous day" onClick={() => shiftReviewDate(-1)}><ChevronLeft size={17} /></button>
                <label className="form-field"><span>Review a day</span><input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || today)} /></label>
                <button className="attendance-day-step" type="button" aria-label="Next day" onClick={() => shiftReviewDate(1)}><ChevronRight size={17} /></button>
                {selectedDate !== today && <button className="attendance-today-button" type="button" onClick={() => setSelectedDate(today)}>Today</button>}
              </div>
              <p>Unmarked classes stay uncertain. Mark attendance after class; you can change a mark later.</p>
            </div>
            {dayClasses.length > 0 && <div className="attendance-review-summary">
              <div className="attendance-review-copy"><strong>{reviewedCount} of {reviewableClasses.length} completed classes reviewed</strong><span>{needsReviewClasses.length ? `${needsReviewClasses.length} need${needsReviewClasses.length === 1 ? "s" : ""} a quick check.` : reviewableClasses.length ? "All completed classes have a status." : "Class check-in opens after each class ends."}</span></div>
              {needsReviewClasses.length > 0 && <button type="button" className="attendance-today-button" aria-pressed={showNeedsReview} onClick={() => setShowNeedsReview((visible) => !visible)}>{showNeedsReview ? "Show all classes" : `Review ${needsReviewClasses.length}`}</button>}
            </div>}
            {dayClasses.length ? showNeedsReview && !visibleDayClasses.length ? <div className="attendance-empty attendance-reviewed-empty"><Check size={20} /><h3>Everything is reviewed</h3><button type="button" className="text-button" onClick={() => setShowNeedsReview(false)}>Show all classes</button></div> : <ul className="attendance-class-list">{visibleDayClasses.map((occurrence) => {
              const slot = app.timetable.find((entry) => entry.id === occurrence.slotId);
              const record = recordMap.get(occurrence.id);
              const subject = slot && linkedSubject(slot);
              const canMarkAttendance = occurrence.date < today || (occurrence.date === today && occurrence.endMinute <= now.getHours() * 60 + now.getMinutes());
              const currentState = attendanceChoices.find(([value]) => value === record?.state)?.[1] ?? "Unconfirmed";
              const attendanceHint = !subject ? "Link a subject to record" : !canMarkAttendance ? "Available after class" : "";
              return <li key={occurrence.id} className="attendance-class-row">
                <div className="attendance-class-time"><strong>{niceTime(occurrence.startTime)}</strong><span>{niceTime(occurrence.endTime)}</span></div>
                <div className="attendance-class-detail"><strong>{occurrence.title}</strong><span>{occurrence.location || "Class location not set"}</span>{!subject && <label className="attendance-link-subject"><span>Link this class to a subject</span><select value="" onChange={(event) => dispatch(updateTimetableEntry({ ...slot, subjectId: event.target.value }))}><option value="" disabled>Choose subject…</option>{app.subjects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}</div>
                <div className="attendance-mark-area"><span className="attendance-current-state">{currentState}{attendanceHint && ` · ${attendanceHint}`}</span><div className="attendance-mark-buttons">{attendanceChoices.map(([value, label]) => <button key={value} type="button" disabled={!subject || !canMarkAttendance} aria-pressed={record?.state === value} className={record?.state === value ? "selected" : ""} onClick={() => recordClass(occurrence, value)}>{value === "present" && <Check size={13} />}{label}</button>)}</div></div>
              </li>;
            })}</ul> : <div className="attendance-empty"><CalendarCheck size={23} /><h3>No scheduled classes on this day</h3><p>Add your weekly classes on the Coach page, then come back here to review attendance.</p><Link to="/coach">Open timetable <ArrowUpRight size={14} /></Link></div>}
          </section>

          <section className="attendance-panel" aria-labelledby="attendance-subject-heading">
            <div className="attendance-panel-heading"><div><p className="eyebrow ink-eyebrow">Conservative estimate</p><h2 id="attendance-subject-heading">By subject</h2></div><CircleHelp size={19} /></div>
            {!app.subjects.length ? <p className="attendance-empty-inline">Add subjects first to track attendance.</p> : <><label className="attendance-estimate-subject"><span>Choose a subject</span><select aria-label="Attendance estimate subject" value={activeEstimateSubject?.subjectId ?? ""} onChange={(event) => setSelectedEstimateSubject(event.target.value)}>{app.subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label><div className="attendance-subject-list">{activeEstimateSubject && [activeEstimateSubject].map((row) => {
              const anchor = app.attendanceAnchors.find((item) => item.subjectId === row.subjectId);
              const subject = app.subjects.find((item) => item.id === row.subjectId);
              const recentClasses = getRecentSubjectOccurrences({ subject, subjects: app.subjects, timetable: app.timetable, attendanceRecords: app.attendanceRecords, anchor, attendanceSettings: app.attendanceSettings, now });
              const low = row.lowPercent === null ? 0 : Math.max(0, Math.min(100, row.lowPercent));
              const high = row.highPercent === null ? 0 : Math.max(low, Math.min(100, row.highPercent));
              const risk = !schoolMode && row.lowPercent !== null && row.lowPercent < row.requirement * 100;
              const closeToTarget = !risk && row.safeBunks !== null && row.safeBunks <= 2;
              return <article className="attendance-subject-card" key={row.subjectId}>
                <div className="attendance-subject-top"><div><h3>{row.subjectName}</h3><p>{row.hasBaseline ? `${row.attended} attended · ${row.held} counted · ${row.unconfirmed} unconfirmed` : "Add term dates or portal totals to begin the estimate."}</p></div><span className={`attendance-risk-tag${risk ? " at-risk" : closeToTarget ? " near-target" : row.lowPercent !== null ? " on-track" : ""}`}>{schoolMode ? row.lowPercent !== null ? "Tracking" : "Set baseline" : risk ? "Needs attention" : closeToTarget ? "Close to target" : row.lowPercent !== null ? "On track" : "Set baseline"}</span></div>
                {row.lowPercent !== null && <><div className="attendance-range-label"><strong>{Math.floor(row.lowPercent)}–{Math.ceil(row.highPercent)}%</strong><span>{schoolMode ? "possible range · unconfirmed classes shown as uncertainty" : `possible range · warnings use ${Math.floor(row.lowPercent)}%`}</span></div><div className="attendance-range-track" role="img" aria-label={`${Math.floor(row.lowPercent)} to ${Math.ceil(row.highPercent)} percent attendance range`}><span style={{ left: `${low}%`, width: `${Math.max(1, high - low)}%` }} /><i style={{ left: `${low}%` }} /></div>{schoolMode ? <p className="attendance-guidance">Attendance is shown as a class record only. No college safe-bunk or 75% target is applied to your school profile.</p> : <><div className="attendance-target-row"><span>Minimum target</span><label><select aria-label={`Minimum attendance for ${row.subjectName}`} value={row.requirement} onChange={(event) => dispatch(setAttendanceRequirement({ subjectId: row.subjectId, requirement: Number(event.target.value) }))}>{requirementChoices.map((value) => <option value={value} key={value}>{Math.round(value * 100)}%</option>)}</select></label></div>{risk ? <p className="attendance-guidance attendance-guidance-warning">{row.recoveryClasses === null ? "A perfect attendance target cannot be reached from this baseline; attend every remaining class and check the portal." : !row.recoveryReachable ? "The target cannot be reached by the semester end, even if you attend every class. Check the official portal for the current figure." : `Attend the next ${row.recoveryClasses} classes in a row to reach your target.`}</p> : row.safeBunks === null ? <p className="attendance-guidance">{row.hasSchedule ? "Set the term end date to calculate a cautious number of classes you could miss." : "Link weekly classes to this subject before calculating a safe-bunk count."}</p> : closeToTarget ? <p className="attendance-guidance attendance-guidance-warning">Your low-end estimate leaves room for no more than <strong>{row.safeBunks}</strong> missed {row.safeBunks === 1 ? "class" : "classes"}. Check the portal if any classes are still uncertain.</p> : <p className="attendance-guidance">At most <strong>{row.safeBunks}</strong> upcoming {row.safeBunks === 1 ? "class" : "classes"} could be missed while staying at or above the target, using the low estimate.</p>}</>}</>}
                {!row.hasSchedule && row.lowPercent === null && <p className="attendance-guidance">Link a weekly class to this subject on the timetable page to estimate attendance.</p>}
                <details className="attendance-history-details"><summary>Recent classes {recentClasses.length ? `· ${recentClasses.length}` : ""}</summary>{recentClasses.length ? <ul className="attendance-history-list">{recentClasses.map((occurrence) => <li key={occurrence.id}><span><strong>{niceDate(occurrence.date, { weekday: "short", month: "short", day: "numeric" })}</strong><small>{niceTime(occurrence.startTime)}</small></span><label className="attendance-history-state"><span className="sr-only">Attendance status for {occurrence.title}, {niceDate(occurrence.date)}</span><select value={occurrence.state} onChange={(event) => recordClass(occurrence, event.target.value)}>{attendanceChoices.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></li>)}</ul> : <p className="attendance-empty-inline">Set a semester start date or portal baseline to see recent classes here.</p>}</details>
                <details className="attendance-anchor-details" key={`${row.subjectId}:${anchor?.asOfDate ?? ""}:${anchor?.attended ?? ""}:${anchor?.held ?? ""}`}><summary>{anchor ? `Portal baseline · ${anchor.attended}/${anchor.held} as of ${niceDate(anchor.asOfDate, { month: "short", day: "numeric", year: "numeric" })}` : "Use official portal totals as a baseline"}</summary><form className="attendance-anchor-form" onSubmit={(event) => saveAnchor(event, row.subjectId)}>
                  <label className="form-field"><span>Portal date</span><input name="asOfDate" type="date" required max={today} defaultValue={anchor?.asOfDate ?? today} /></label>
                  <label className="form-field"><span>Attended</span><input name="attended" type="number" required min="0" max="10000" defaultValue={anchor?.attended ?? ""} /></label>
                  <label className="form-field"><span>Held</span><input name="held" type="number" required min="1" max="10000" defaultValue={anchor?.held ?? ""} /></label>
                  <button className="secondary-action" type="submit">Save portal baseline</button>
                </form>{anchorErrors[row.subjectId] && <p className="attendance-form-error" role="alert">{anchorErrors[row.subjectId]}</p>}{anchor && <button className="attendance-remove-anchor" type="button" onClick={() => dispatch(setAttendanceAnchor({ subjectId: row.subjectId, anchor: null }))}>Remove baseline</button>}</details>
              </article>;
            })}</div></>}
          </section>

          <section className="attendance-panel attendance-reflection" aria-labelledby="daily-reflection-heading">
            <div><p className="eyebrow ink-eyebrow">A quick daily check-in</p><h2 id="daily-reflection-heading">Did you study today?</h2><p>This private note helps you notice when you studied without starting a tracked session.</p></div>
            <div className="daily-reflection-options">{[["yes", "Yes"], ["no", "Not today"], ["without_session", "Yes, without a session"]].map(([value, label]) => <button type="button" key={value} aria-pressed={dailyReview === value} className={dailyReview === value ? "selected" : ""} onClick={() => dispatch(setDayCheckIn({ date: today, answer: value }))}>{label}</button>)}</div>
          </section>
        </div>

        <aside className="attendance-side-column">
          <section className="attendance-panel attendance-term-panel" aria-labelledby="term-heading">
            <div className="attendance-panel-heading"><div><p className="eyebrow ink-eyebrow">Set a fair baseline</p><h2 id="term-heading">Term dates</h2></div><Clock3 size={18} /></div>
            <p>These dates determine which recurring classes count. If you enter portal totals, StudyLoop counts only classes after that date. School profiles use attendance as a record without college safe-bunk targets.</p>
            <form className="attendance-term-form" onSubmit={saveTerm}>
              <label className="form-field"><span>Term starts</span><input type="date" value={termDraft.termStartDate} onChange={(event) => setTermDraft((current) => ({ ...current, termStartDate: event.target.value }))} /></label>
              <label className="form-field"><span>Term ends</span><input type="date" value={termDraft.termEndDate} onChange={(event) => setTermDraft((current) => ({ ...current, termEndDate: event.target.value }))} /></label>
              {termError && <p className="attendance-form-error" role="alert">{termError}</p>}
              <button className="secondary-action" type="submit">Save dates</button>
            </form>
            <div className="attendance-calculation-note"><CircleHelp size={15} /><p>Unconfirmed classes count as missed in the low estimate and attended only in the high estimate. Excused and not-held classes are excluded.</p></div>
          </section>

          <section className="attendance-panel events-panel" aria-labelledby="events-heading">
            <div className="attendance-panel-heading"><div><p className="eyebrow ink-eyebrow">Your deadlines</p><h2 id="events-heading">Quizzes & assignments</h2></div><CalendarPlus size={19} /></div>
            <form className="attendance-event-form" onSubmit={saveEvent}>
              <label className="form-field"><span>Subject</span><select required value={eventForm.subjectId} onChange={(event) => setEventForm((current) => ({ ...current, subjectId: event.target.value }))}><option value="" disabled>Choose subject</option>{app.subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
              <div className="attendance-event-inline"><label className="form-field"><span>Type</span><select value={eventForm.type} onChange={(event) => setEventForm((current) => ({ ...current, type: event.target.value }))}>{eventTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="form-field"><span>Date</span><input type="date" required value={eventForm.date} onChange={(event) => setEventForm((current) => ({ ...current, date: event.target.value }))} /></label></div>
              <div className="attendance-event-inline"><label className="form-field"><span>Title</span><input required maxLength={160} value={eventForm.title} onChange={(event) => setEventForm((current) => ({ ...current, title: event.target.value }))} placeholder="Unit 2 quiz" /></label><label className="form-field"><span>Time (optional)</span><input type="time" value={eventForm.time} onChange={(event) => setEventForm((current) => ({ ...current, time: event.target.value }))} /></label></div>
              <label className="form-field"><span>Topics (optional)</span><textarea rows={2} maxLength={1000} value={eventForm.topics} onChange={(event) => setEventForm((current) => ({ ...current, topics: event.target.value }))} placeholder="Chapters or topics to revise" /></label>
              {eventError && <p className="attendance-form-error" role="alert">{eventError}</p>}
              <div className="attendance-event-actions"><button className="secondary-action" type="submit">{eventForm.id ? <><Check size={14} /> Save changes</> : <><CalendarPlus size={14} /> Add deadline</>}</button>{eventForm.id && <button className="text-button" type="button" onClick={() => { setEventForm(createBlankEvent(today, app.subjects[0]?.id ?? "")); setEventError(""); }}>Cancel edit</button>}</div>
            </form>
            <ul className="attendance-event-list">{events.map((item) => <li key={item.id}>
              <div className="attendance-event-date"><strong>{niceDate(item.date, { month: "short", day: "numeric" })}</strong>{item.time && <span>{niceTime(item.time)}</span>}</div>
              <div className="attendance-event-copy"><strong>{item.title}</strong><span>{app.subjects.find((subject) => subject.id === item.subjectId)?.name ?? "Subject removed"} · {eventTypes.find(([value]) => value === item.type)?.[1] ?? item.type}</span>{item.topics && <small>{item.topics}</small>}</div>
              <button type="button" className="icon-action" aria-label={`Edit ${item.title}`} onClick={() => { setEventForm({ ...item, time: item.time ?? "" }); setEventError(""); }}><Pencil size={14} /></button>
              <button type="button" className="icon-action danger-action" aria-label={`Remove ${item.title}`} onClick={() => { dispatch(deleteCalendarEvent(item.id)); if (eventForm.id === item.id) setEventForm(createBlankEvent(today, app.subjects[0]?.id ?? "")); }}><Trash2 size={14} /></button>
            </li>)}</ul>
            {!events.length && <p className="attendance-empty-inline">No upcoming quizzes, tests, or assignments yet.</p>}
          </section>
        </aside>
      </div>
    </main>
  );
}
