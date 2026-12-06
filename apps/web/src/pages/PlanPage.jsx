import { CalendarDays, Check, RefreshCw, Sparkles } from "lucide-react";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { generatePlan, toggleTask, toDateKey } from "../state/appSlice.js";

function weekdayLabel(dateKey) {
  const date = new Date(`${dateKey}T00:00:00`);
  const today = toDateKey(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (dateKey === today) return "Today";
  if (dateKey === toDateKey(tomorrow)) return "Tomorrow";
  return date.toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" });
}

export default function PlanPage() {
  const dispatch = useDispatch();
  const { tasks, subjects, sessions, marks, dailyAvailableHours, planGeneratedAt, planHorizonDays, timetable, calendarEvents } = useSelector((state) => state.app);
  const [selectedHorizon, setSelectedHorizon] = useState(planHorizonDays);
  const subjectMap = Object.fromEntries(subjects.map((subject) => [subject.id, subject.name]));
  const grouped = tasks.reduce((result, task) => {
    const date = task.date ?? toDateKey(new Date());
    result[date] ??= [];
    result[date].push(task);
    return result;
  }, {});
  const sortedDays = Object.keys(grouped).sort();
  const completed = tasks.filter((task) => task.done).length;
  const planSummary = planGeneratedAt ? `${planHorizonDays}-day plan` : tasks.length ? "Starter tasks" : "No plan yet";
  const taskSummary = planGeneratedAt
    ? `${completed} of ${tasks.length} study blocks checked off`
    : `${tasks.length} starter ${tasks.length === 1 ? "task" : "tasks"} shown on Home`;

  return (
    <main className="content-page">
      <header className="content-intro plan-intro">
        <p className="eyebrow">Your study plan</p>
        <h1>A plan with room to breathe.</h1>
        <p>Build a practical 7- or 14-day outline around classes, deadlines, exam dates, attendance risk, recent study time, and the hours you actually have available.</p>
      </header>

      <section className="plan-summary">
        <div><span className="plan-summary-icon"><CalendarDays size={17} /></span><p><strong>{planSummary}</strong><small>{taskSummary}</small></p></div>
        <div className="plan-summary-actions"><label className="plan-horizon-control"><span>Plan length</span><select value={selectedHorizon} onChange={(event) => setSelectedHorizon(Number(event.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option></select></label><button className="primary-action" type="button" disabled={!subjects.length} onClick={() => dispatch(generatePlan(selectedHorizon))}><RefreshCw size={15} />{planGeneratedAt ? "Regenerate plan" : `Generate ${selectedHorizon}-day plan`}</button></div>
      </section>

      {!subjects.length ? <div className="empty-records"><h3>Add a subject to plan your week</h3><p>Your exam dates and subjects help distribute study time across the week.</p></div> : sortedDays.length ? <section className="plan-days" aria-label="Study plan by day">
        {sortedDays.map((date) => {
          const dayTasks = grouped[date].sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
          const minutes = dayTasks.reduce((total, task) => total + Number(task.minutes ?? 50), 0);
          return <section className="plan-day" key={date}>
            <header className="plan-day-heading"><div><p className="eyebrow">{weekdayLabel(date)}</p><h2>{minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} m` : ""}` : `${minutes} min`} planned</h2></div><span>{dayTasks.filter((task) => task.done).length}/{dayTasks.length} done</span></header>
            <div className="plan-task-list">{dayTasks.map((task) => <button type="button" key={task.id} aria-pressed={task.done} className={`plan-task${task.done ? " task-done" : ""}${task.next && !task.done ? " task-next" : ""}`} onClick={() => dispatch(toggleTask(task.id))}>
              <span className="task-check">{task.done && <Check size={13} />}</span><span className="plan-task-time">{task.time || "Flexible"}<small>{task.minutes ?? 50} min</small></span><span className="plan-task-copy"><strong>{task.title}</strong><small>{subjectMap[task.subjectId] ?? task.subject ?? "Subject removed"} <span>·</span> {task.kind}</small></span>{task.next && !task.done && <span className="next-tag">Next</span>}
            </button>)}</div>
          </section>;
        })}
      </section> : <div className="empty-records"><h3>Your week is open</h3><p>Generate a suggested plan to create a balanced set of study blocks.</p></div>}

      <aside className="plan-method-note"><Sparkles size={16} /><p><strong>How this suggestion works</strong><span>It avoids your classes and fixed commitments, leaves requested breaks, and does not place a block over a timed assessment. It prioritizes nearer exams and quizzes, subjects you haven’t studied recently, attendance risk when you’ve entered a baseline, and lower results when available. With at least two ratings in a two-hour window, it schedules around your best-rated time; otherwise it uses your preferred start time. This transparent plan runs locally and is not an AI prediction. Your plan uses {dailyAvailableHours} available study hours per day; {timetable.length} weekly class slots, {calendarEvents.length} deadlines, {sessions.length} sessions, and {marks.length} results are on record.</span></p></aside>
      {planGeneratedAt && <p className="plan-updated">Last generated {new Date(planGeneratedAt).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}</p>}
    </main>
  );
}
