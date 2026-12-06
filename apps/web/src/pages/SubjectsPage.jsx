import { CalendarDays, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addSubject, deleteSubject, toDateKey, updateSubject } from "../state/appSlice.js";

const emptyForm = { name: "", examDate: "" };

function daysBetween(from, to) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  return Math.floor((end - start) / 86_400_000);
}

export default function SubjectsPage() {
  const dispatch = useDispatch();
  const { subjects, sessions, activeSession } = useSelector((state) => state.app);
  const today = toDateKey(new Date());
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const rows = useMemo(() => subjects.map((subject) => {
    const subjectSessions = sessions.filter((session) => session.subjectId === subject.id);
    const lastSession = subjectSessions.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))[0];
    const hours = subjectSessions.reduce((sum, session) => sum + Number(session.actualMinutes || 0), 0) / 60;
    return { ...subject, hours, sessionCount: subjectSessions.length, idleDays: lastSession ? Math.max(0, daysBetween(toDateKey(new Date(lastSession.startedAt)), today)) : null };
  }), [subjects, sessions, today]);

  const resetForm = () => { setForm(emptyForm); setEditingId(null); };

  const submit = (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    if (editingId) dispatch(updateSubject({ id: editingId, name, examDate: form.examDate || "" }));
    else dispatch(addSubject({ name, examDate: form.examDate || "" }));
    resetForm();
  };

  const startEdit = (subject) => {
    setEditingId(subject.id);
    setForm({ name: subject.name, examDate: subject.examDate ?? "" });
    document.getElementById("subject-name")?.focus();
  };

  const remove = (subject) => {
    const confirmed = window.confirm(`Delete ${subject.name}? Its marks and planned tasks will also be removed. Past session records will stay in your history.`);
    if (confirmed) dispatch(deleteSubject(subject.id));
  };

  return (
    <main className="content-page">
      <header className="content-intro">
        <p className="eyebrow">Your subjects</p>
        <h1>Make room for every subject.</h1>
        <p>Add subjects and exam dates. StudyLoop uses these details to shape your plan and point out subjects that may need attention.</p>
      </header>

      <section className="editor-panel" aria-labelledby="subject-form-title">
        <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">Subject details</p><h2 id="subject-form-title">{editingId ? "Edit subject" : "Add a subject"}</h2></div></div>
        <form className="data-form subject-form" onSubmit={submit}>
          <label className="form-field"><span>Subject name</span><input id="subject-name" autoComplete="off" maxLength={60} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Database Systems" /></label>
          <label className="form-field"><span>Exam date <small>optional</small></span><input type="date" value={form.examDate} onChange={(event) => setForm({ ...form, examDate: event.target.value })} /></label>
          <div className="form-actions"><button className="primary-action" type="submit">{editingId ? <Check size={16} /> : <Plus size={16} />}{editingId ? "Save changes" : "Add subject"}</button>{editingId && <button className="quiet-action" type="button" onClick={resetForm}><X size={15} /> Cancel</button>}</div>
        </form>
      </section>

      <section className="records-section" aria-labelledby="subjects-list-title">
        <div className="records-heading"><h2 id="subjects-list-title">Your subjects</h2><span>{subjects.length} {subjects.length === 1 ? "subject" : "subjects"}</span></div>
        {rows.length ? <div className="subject-list">{rows.map((subject) => (
          <article className="subject-row" key={subject.id}>
            <span className={`subject-swatch ${subject.color ?? "mint"}`} aria-hidden="true" />
            <div className="subject-main"><h3>{subject.name}</h3><p>{subject.examDate ? <><CalendarDays size={13} /> Exam {new Date(`${subject.examDate}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })}</> : "No exam date set"}</p></div>
            <div className="subject-metric"><strong>{subject.hours.toFixed(subject.hours < 10 ? 1 : 0)} h</strong><span>{subject.sessionCount} sessions</span></div>
            <div className="subject-metric idle-metric"><strong>{subject.idleDays === null ? "—" : `${subject.idleDays} d`}</strong><span>since last session</span></div>
            <div className="row-actions"><button className="icon-action" type="button" onClick={() => startEdit(subject)} aria-label={`Edit ${subject.name}`}><Pencil size={15} /></button><button className="icon-action danger-action" type="button" disabled={activeSession?.subjectId === subject.id} title={activeSession?.subjectId === subject.id ? "Finish the active session before deleting this subject" : `Delete ${subject.name}`} onClick={() => remove(subject)} aria-label={`Delete ${subject.name}`}><Trash2 size={15} /></button></div>
          </article>
        ))}</div> : <div className="empty-records"><h3>No subjects added yet</h3><p>Add your first subject above to start planning study time.</p></div>}
      </section>
    </main>
  );
}
