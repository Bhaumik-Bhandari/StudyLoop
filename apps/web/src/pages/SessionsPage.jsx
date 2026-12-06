import { Check, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addManualSession, deleteSession, toDateKey, updateSession } from "../state/appSlice.js";

const todayKey = () => toDateKey(new Date());
const dayKey = (session) => toDateKey(new Date(session.startedAt ?? session.endedAt));
const makeForm = (subjectId = "") => ({ subjectId, date: todayKey(), time: "12:00", actualMinutes: 25, focusRating: 4, mode: "paper" });

export default function SessionsPage() {
  const dispatch = useDispatch();
  const { subjects, sessions } = useSelector((state) => state.app);
  const [form, setForm] = useState(() => makeForm(subjects[0]?.id ?? ""));
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [filterSubject, setFilterSubject] = useState("all");
  const [filterDate, setFilterDate] = useState("");
  const sorted = useMemo(() => [...sessions].sort((a, b) => b.startedAt - a.startedAt), [sessions]);
  const visible = sorted.filter((session) => (filterSubject === "all" || session.subjectId === filterSubject) && (!filterDate || dayKey(session) === filterDate));
  const grouped = visible.reduce((groups, session) => {
    const date = dayKey(session);
    groups[date] ??= [];
    groups[date].push(session);
    return groups;
  }, {});

  const closeForm = () => { setShowForm(false); setEditingId(null); setForm(makeForm(subjects[0]?.id ?? "")); };
  const addSession = (event) => {
    event.preventDefault();
    const minutes = Number(form.actualMinutes);
    const rating = Number(form.focusRating);
    if (!form.subjectId || !form.date || form.date > todayKey() || !Number.isInteger(minutes) || minutes < 1 || minutes > 720 || rating < 1 || rating > 5) return;
    if (editingId) dispatch(updateSession({ id: editingId, date: form.date, time: form.time, actualMinutes: minutes, focusRating: rating }));
    else dispatch(addManualSession({ ...form, actualMinutes: minutes, focusRating: rating }));
    closeForm();
  };
  const startEdit = (session) => {
    const date = new Date(session.startedAt);
    setEditingId(session.id);
    setShowForm(true);
    setForm({ subjectId: session.subjectId, date: dayKey(session), time: `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`, actualMinutes: session.actualMinutes, focusRating: session.focusRating, mode: "paper" });
    document.getElementById("manual-session-date")?.focus();
  };
  const formatGroupDate = (key) => {
    if (key === todayKey()) return "Today";
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (key === toDateKey(yesterday)) return "Yesterday";
    return new Date(`${key}T00:00:00`).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
  };

  return (
    <main className="content-page">
      <header className="content-intro">
        <p className="eyebrow">Session history</p>
        <h1>Every focused block adds up.</h1>
        <p>Review your recorded study time, add paper sessions, and make a quick correction when a session needs it.</p>
      </header>

      <section className="session-toolbar" aria-label="Session controls">
        <div className="session-filters">
          <label className="filter-field"><span>Subject</span><select value={filterSubject} onChange={(event) => setFilterSubject(event.target.value)}><option value="all">All subjects</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
          <label className="filter-field"><span>Day</span><input type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} /></label>
        </div>
        <button className="primary-action" type="button" disabled={!subjects.length} onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(makeForm(subjects[0]?.id ?? "")); }}><Plus size={16} /> Add paper session</button>
      </section>

      {showForm && <section className="editor-panel session-entry-panel" aria-labelledby="session-entry-title">
        <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">{editingId ? "Update your record" : "Manual session"}</p><h2 id="session-entry-title">{editingId ? "Edit session" : "Log study time"}</h2></div><button type="button" className="icon-action" onClick={closeForm} aria-label="Close form"><X size={16} /></button></div>
        <form className="data-form manual-session-form" onSubmit={addSession}>
          <label className="form-field"><span>Subject</span><select required value={form.subjectId} onChange={(event) => setForm({ ...form, subjectId: event.target.value })}>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
          <label className="form-field"><span>Date</span><input id="manual-session-date" type="date" max={todayKey()} required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
          <label className="form-field"><span>Start time</span><input type="time" required value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></label>
          <label className="form-field"><span>Minutes studied</span><input type="number" required min="1" max="720" step="1" value={form.actualMinutes} onChange={(event) => setForm({ ...form, actualMinutes: event.target.value })} /></label>
          <label className="form-field"><span>Focus rating</span><select value={form.focusRating} onChange={(event) => setForm({ ...form, focusRating: event.target.value })}>{[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} / 5</option>)}</select></label>
          <div className="form-actions"><button className="primary-action" type="submit"><Check size={16} />{editingId ? "Save changes" : "Save session"}</button><button className="quiet-action" type="button" onClick={closeForm}>Cancel</button></div>
        </form>
      </section>}

      <section className="records-section" aria-label="Study sessions">
        {Object.keys(grouped).length ? Object.entries(grouped).map(([date, daySessions]) => (
          <div className="session-day" key={date}>
            <div className="records-heading"><h2>{formatGroupDate(date)}</h2><span>{daySessions.reduce((sum, session) => sum + Number(session.actualMinutes || 0), 0)} minutes</span></div>
            <div className="session-list">{daySessions.map((session) => (
              <article className="session-row" key={session.id}>
                <div className="session-row-time"><strong>{Number(session.actualMinutes || 0) >= 60 ? `${(Number(session.actualMinutes) / 60).toFixed(1)} h` : `${session.actualMinutes} min`}</strong><span>{new Date(session.startedAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}</span></div>
                <div className="session-row-main"><h3>{session.subjectName}</h3><p>{session.mode === "paper" ? "Paper" : "Screen"} study {session.manual && <span className="manual-tag">Manual entry</span>}</p></div>
                <div className="session-rating" aria-label={`Focus rating ${session.focusRating} out of 5`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={12} fill={star <= session.focusRating ? "currentColor" : "none"} />)}</div>
                <div className="row-actions"><button className="icon-action" type="button" onClick={() => startEdit(session)} aria-label={`Edit ${session.subjectName} session`}><Pencil size={15} /></button><button className="icon-action danger-action" type="button" onClick={() => window.confirm("Delete this session from your history?") && dispatch(deleteSession(session.id))} aria-label={`Delete ${session.subjectName} session`}><Trash2 size={15} /></button></div>
              </article>
            ))}</div>
          </div>
        )) : <div className="empty-records"><h3>{sessions.length ? "No sessions match those filters" : "Your first session will show up here"}</h3><p>{sessions.length ? "Try another subject or clear the day filter." : "Focus sessions and paper study entries will build your personal history."}</p></div>}
      </section>
    </main>
  );
}
