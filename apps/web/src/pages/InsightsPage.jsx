import { ArrowUpRight, Clock3, LockKeyhole, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { toDateKey } from "../state/appSlice.js";
import { focusWindowLabel, getBestFocusWindow } from "../lib/focusInsights.js";

const startOfToday = () => { const date = new Date(); date.setHours(0, 0, 0, 0); return date; };
const idleFor = (sessions, subjectId) => {
  const recent = sessions.filter((session) => session.subjectId === subjectId).sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!recent) return null;
  const day = new Date(recent.startedAt);
  day.setHours(0, 0, 0, 0);
  return Math.floor((startOfToday() - day) / 86_400_000);
};
const average = (numbers) => numbers.length ? numbers.reduce((sum, number) => sum + number, 0) / numbers.length : null;

export default function InsightsPage() {
  const { subjects, sessions, marks } = useSelector((state) => state.app);
  const weekStart = startOfToday();
  weekStart.setDate(weekStart.getDate() - 6);
  const weeklySessions = sessions.filter((session) => new Date(session.startedAt) >= weekStart);
  const weeklyMinutes = weeklySessions.reduce((sum, session) => sum + Number(session.actualMinutes || 0), 0);
  const weeklyHours = weeklyMinutes / 60;
  const bestWindow = getBestFocusWindow(sessions);
  const focusLabel = bestWindow ? focusWindowLabel(bestWindow) : null;
  const subjectData = subjects.map((subject) => {
    const recentSessions = weeklySessions.filter((session) => session.subjectId === subject.id);
    const subjectMarks = marks.filter((mark) => mark.subjectId === subject.id && Number(mark.total) > 0);
    const hours = recentSessions.reduce((sum, session) => sum + Number(session.actualMinutes || 0), 0) / 60;
    const markAverage = average(subjectMarks.map((mark) => Number(mark.score) / Number(mark.total) * 100));
    return { ...subject, hours, markAverage, recentSessionCount: recentSessions.length, markCount: subjectMarks.length, idleDays: idleFor(sessions, subject.id) };
  });
  const maxHours = Math.max(1, ...subjectData.map((subject) => subject.hours));
  const neglected = subjectData.filter((subject) => subject.idleDays === null || subject.idleDays >= 7);

  return (
    <main className="content-page insights-page">
      <header className="content-intro">
        <p className="eyebrow">Study insights</p>
        <h1>Patterns from your own routine.</h1>
        <p>These summaries come from the sessions and marks saved in this browser. They describe patterns, not promises about future grades.</p>
      </header>

      <section className="insight-grid" aria-label="Personal study insights">
        <article className="insight-card insight-primary">
          <span className="insight-icon"><Clock3 size={17} /></span><p className="eyebrow ink-eyebrow">Last 7 days</p><strong className="insight-big-number">{weeklyHours.toFixed(1)}<small> h</small></strong><p className="insight-copy">across {weeklySessions.length} recorded {weeklySessions.length === 1 ? "session" : "sessions"}</p>
          <Link className="insight-link" to="/sessions">Review sessions <ArrowUpRight size={14} /></Link>
        </article>
        <article className="insight-card">
          <span className="insight-icon"><TrendingUp size={17} /></span><p className="eyebrow ink-eyebrow">Most-loved study window</p>{bestWindow ? <><strong className="insight-focus-time">{focusLabel}</strong><p className="insight-copy">Average focus rating {bestWindow.average.toFixed(1)} / 5, based on {bestWindow.count} {bestWindow.count === 1 ? "session" : "sessions"}.</p></> : <><strong className="insight-focus-time">Still learning</strong><p className="insight-copy">Rate at least three sessions in the same two-hour window to find your best time.</p></>}</article>
        <article className="insight-card insight-neglected">
          <p className="eyebrow ink-eyebrow">Subjects needing a check-in</p>{neglected.length ? <div className="neglected-list">{neglected.slice(0, 4).map((subject) => <div key={subject.id}><strong>{subject.name}</strong><span>{subject.idleDays === null ? "No sessions yet" : `${subject.idleDays} days since last session`}</span></div>)}</div> : <p className="insight-copy">You’ve studied each subject within the last week. Keep choosing a pace that works for you.</p>}
        </article>
      </section>

      <section className="records-section insight-study-marks" aria-labelledby="study-marks-heading">
        <div className="records-heading"><div><p className="eyebrow">Personal trend</p><h2 id="study-marks-heading">Weekly study time and marks</h2></div><span>{weeklySessions.length} sessions · {marks.length} results</span></div>
        {subjectData.length ? <div className="comparison-list">{subjectData.map((subject) => <article className="comparison-row" key={subject.id}>
          <div className="comparison-heading"><strong>{subject.name}</strong><span>{subject.hours.toFixed(1)} h studied · {subject.markAverage === null ? "No marks yet" : `${Math.round(subject.markAverage)}% average`}</span></div>
          <div className="comparison-bars" role="img" aria-label={`${subject.name}: ${subject.hours.toFixed(1)} study hours and ${subject.markAverage === null ? "no marks" : `${Math.round(subject.markAverage)} percent marks average`}`}>
            <div className="comparison-bar-track"><div className="comparison-bar study-bar" style={{ width: `${Math.max(subject.hours > 0 ? 4 : 0, subject.hours / maxHours * 100)}%` }} title={`${subject.hours.toFixed(1)} study hours`} /></div>
            {subject.markAverage !== null && <div className="comparison-bar-track"><div className="comparison-bar marks-bar" style={{ width: `${Math.max(subject.markAverage > 0 ? 4 : 0, subject.markAverage)}%` }} title={`${Math.round(subject.markAverage)}% average marks`} /></div>}
          </div>
          <small className="comparison-sample">{subject.recentSessionCount} {subject.recentSessionCount === 1 ? "session" : "sessions"} in the last 7 days{subject.markCount ? ` · ${subject.markCount} ${subject.markCount === 1 ? "result" : "results"} entered` : " · add a result to compare"}.</small>
        </article>)}</div> : <div className="empty-records"><h3>Add a subject to start a personal trend</h3><p>Study and marks data will appear here as you record them.</p></div>}
        <div className="chart-legend"><span><i className="legend-dot study-dot" />Focus hours · last 7 days</span><span><i className="legend-dot marks-dot" />Average marks · all results</span></div>
      </section>

      <aside className="class-privacy-note"><LockKeyhole size={17} /><div><strong>Class comparison is not available yet</strong><p>It will only appear when privacy-safe aggregate data from at least 20 students is available. This prototype doesn’t collect or compare class data.</p></div></aside>
      <p className="insight-timezone-note">Session times use this device’s local time. Today is {new Date(`${toDateKey(new Date())}T00:00:00`).toLocaleDateString("en", { month: "long", day: "numeric" })}.</p>
    </main>
  );
}
