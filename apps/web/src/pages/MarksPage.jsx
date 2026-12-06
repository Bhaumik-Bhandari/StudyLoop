import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addMark, deleteMark, updateMark } from "../state/appSlice.js";

const examTypes = ["Quiz", "Assignment", "Midterm", "Final exam", "Other"];
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const freshForm = (subjectId = "") => ({ subjectId, type: "Quiz", title: "", score: "", total: "100", date: today() });

export default function MarksPage() {
  const dispatch = useDispatch();
  const { subjects, marks } = useSelector((state) => state.app);
  const [form, setForm] = useState(() => freshForm(subjects[0]?.id ?? ""));
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const subjectNames = useMemo(() => Object.fromEntries(subjects.map((subject) => [subject.id, subject.name])), [subjects]);

  const reset = () => { setForm(freshForm(subjects[0]?.id ?? "")); setEditingId(null); setError(""); };
  const submit = (event) => {
    event.preventDefault();
    const score = Number(form.score);
    const total = Number(form.total);
    if (!form.subjectId || !form.date || !Number.isFinite(score) || !Number.isFinite(total) || total <= 0 || score < 0 || score > total) {
      setError("Enter a score from 0 up to the total marks, and choose a subject and date.");
      return;
    }
    const payload = { ...form, title: form.title.trim(), score, total };
    if (editingId) dispatch(updateMark({ id: editingId, ...payload }));
    else dispatch(addMark(payload));
    reset();
  };
  const edit = (mark) => {
    setEditingId(mark.id);
    setForm({ subjectId: mark.subjectId, type: mark.type, title: mark.title ?? "", score: String(mark.score), total: String(mark.total), date: mark.date });
    setError("");
    document.getElementById("mark-subject")?.focus();
  };

  return (
    <main className="content-page">
      <header className="content-intro">
        <p className="eyebrow">Exam results</p>
        <h1>Your marks stay yours.</h1>
        <p>Record a score after each assessment. In this prototype, marks are saved only in this browser and are not shared with classmates.</p>
      </header>

      {subjects.length ? <section className="editor-panel" aria-labelledby="mark-form-title">
        <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">Private to this browser</p><h2 id="mark-form-title">{editingId ? "Edit result" : "Add a result"}</h2></div></div>
        <form className="data-form marks-form" onSubmit={submit}>
          <label className="form-field"><span>Subject</span><select id="mark-subject" required value={form.subjectId} onChange={(event) => setForm({ ...form, subjectId: event.target.value })}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          <label className="form-field"><span>Assessment</span><select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{examTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
          <label className="form-field"><span>Name <small>optional</small></span><input maxLength={60} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Unit 2 test" /></label>
          <div className="score-pair"><label className="form-field score-field"><span>Score</span><input type="number" required min="0" step="0.5" value={form.score} onChange={(event) => setForm({ ...form, score: event.target.value })} placeholder="0" /></label><span className="score-divider" aria-hidden="true">out of</span><label className="form-field score-field"><span>Total marks</span><input type="number" required min="0.5" step="0.5" value={form.total} onChange={(event) => setForm({ ...form, total: event.target.value })} /></label></div>
          <label className="form-field"><span>Date</span><input type="date" required max={today()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
          <div className="form-actions"><button className="primary-action" type="submit">{editingId ? <Check size={16} /> : <Plus size={16} />}{editingId ? "Save changes" : "Save result"}</button>{editingId && <button className="quiet-action" type="button" onClick={reset}><X size={15} /> Cancel</button>}</div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      </section> : <div className="empty-records"><h3>Add a subject first</h3><p>Marks are recorded under a subject. Set up your subject list before adding results.</p></div>}

      <section className="records-section" aria-labelledby="marks-list-title">
        <div className="records-heading"><h2 id="marks-list-title">Your results</h2><span>{marks.length} {marks.length === 1 ? "result" : "results"}</span></div>
        {marks.length ? <div className="mark-list">{marks.map((mark) => {
          const percent = Number(mark.total) > 0 ? Math.round((Number(mark.score) / Number(mark.total)) * 100) : 0;
          return <article className="mark-row" key={mark.id}>
            <div className="mark-percent" aria-label={`${percent} percent`}>{percent}<small>%</small></div>
            <div className="mark-main"><h3>{mark.title || mark.type}</h3><p>{subjectNames[mark.subjectId] ?? mark.subjectName} <span>·</span> {mark.type} <span>·</span> {new Date(`${mark.date}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</p></div>
            <strong className="mark-score">{mark.score}<span> / {mark.total}</span></strong>
            <div className="row-actions"><button className="icon-action" type="button" onClick={() => edit(mark)} aria-label={`Edit ${mark.title || mark.type} result`}><Pencil size={15} /></button><button className="icon-action danger-action" type="button" onClick={() => window.confirm("Delete this result?") && dispatch(deleteMark(mark.id))} aria-label={`Delete ${mark.title || mark.type} result`}><Trash2 size={15} /></button></div>
          </article>;
        })}</div> : <div className="empty-records"><h3>No marks entered yet</h3><p>Add a quiz or exam result when you’re ready. You control what goes into your personal insights.</p></div>}
      </section>
    </main>
  );
}
