import { ArrowRight, BookOpenCheck, Check, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { saveLocalProfile } from "../state/appSlice.js";

const ordinal = (value) => {
  const number = Number(value);
  const suffix = number % 100 >= 11 && number % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[number % 10] ?? "th");
  return `${value}${suffix}`;
};

export default function OnboardingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { profile, consentAcceptedAt, subjects } = useSelector((state) => state.app);
  const [form, setForm] = useState(profile);
  const [accepted, setAccepted] = useState(Boolean(consentAcceptedAt));

  const save = (event) => {
    event.preventDefault();
    if (!accepted) return;
    dispatch(saveLocalProfile({
      institutionType: form.institutionType === "school" ? "school" : "college",
      fullName: (form.fullName ?? "").trim(),
      college: form.institutionType === "school" ? "" : form.college.trim(),
      branch: form.institutionType === "school" ? "" : form.branch.trim(),
      semester: form.institutionType === "school" ? "" : form.semester.trim(),
      school: form.institutionType === "school" ? form.school.trim() : "",
      grade: form.institutionType === "school" ? form.grade.trim() : "",
      board: form.institutionType === "school" ? form.board.trim() : "",
    }));
    navigate("/", { replace: true });
  };

  return (
    <main className="content-page onboarding-page">
      <header className="content-intro">
        <p className="eyebrow">A little setup</p>
        <h1>Make StudyLoop yours.</h1>
        <p>Add a few optional details and review what this prototype saves before using your study dashboard.</p>
      </header>

      <div className="onboarding-grid">
        <section className="editor-panel onboarding-profile" aria-labelledby="profile-title">
          <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">Your profile · optional</p><h2 id="profile-title">Where are you studying?</h2></div><BookOpenCheck size={20} aria-hidden="true" /></div>
          <form id="local-profile-form" className="data-form onboarding-form" onSubmit={save}>
            <label className="form-field"><span>Your real name <small>optional · private</small></span><input maxLength={80} autoComplete="name" value={form.fullName ?? ""} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="Used to match your own imported records" /></label>
            <label className="form-field"><span>Study level</span><select value={form.institutionType ?? "college"} onChange={(event) => setForm({ ...form, institutionType: event.target.value })}><option value="college">College / university</option><option value="school">School</option></select></label>
            {form.institutionType === "school" ? <>
              <label className="form-field"><span>School <small>optional</small></span><input maxLength={100} autoComplete="organization" value={form.school ?? ""} onChange={(event) => setForm({ ...form, school: event.target.value })} placeholder="School name" /></label>
              <div className="coach-inline-fields"><label className="form-field"><span>Grade or class</span><input maxLength={20} value={form.grade ?? ""} onChange={(event) => setForm({ ...form, grade: event.target.value })} placeholder="e.g. 10" /></label><label className="form-field"><span>Board <small>optional</small></span><input maxLength={60} value={form.board ?? ""} onChange={(event) => setForm({ ...form, board: event.target.value })} placeholder="e.g. CBSE" /></label></div>
            </> : <>
              <label className="form-field"><span>College or university</span><input maxLength={100} autoComplete="organization" value={form.college ?? ""} onChange={(event) => setForm({ ...form, college: event.target.value })} placeholder="College name (optional)" /></label>
              <label className="form-field"><span>Branch or program</span><input maxLength={80} autoComplete="off" value={form.branch ?? ""} onChange={(event) => setForm({ ...form, branch: event.target.value })} placeholder="e.g. Computer science" /></label>
              <label className="form-field"><span>Semester</span><select value={form.semester ?? ""} onChange={(event) => setForm({ ...form, semester: event.target.value })}><option value="">Choose later</option>{Array.from({ length: 12 }, (_, index) => `${index + 1}`).map((semester) => <option key={semester} value={semester}>{ordinal(semester)} semester</option>)}</select></label>
            </>}
          </form>
          <p className="onboarding-subject-count">{subjects.length} sample {subjects.length === 1 ? "subject" : "subjects"} loaded. You can edit your subject list from the Subjects page.</p>
        </section>

        <section className="consent-panel" aria-labelledby="consent-title">
          <div className="consent-heading"><span><LockKeyhole size={18} /></span><div><p className="eyebrow">Local demo privacy</p><h2 id="consent-title">What this version saves</h2></div></div>
          <ul>
            <li>Your profile, subjects, sessions, marks, study plan, timetable, attendance marks, official attendance baselines, assessment dates, daily check-ins, and coach history stay in this browser’s local storage.</li>
            <li>Your optional real name stays private in this browser and helps you check that imported records belong to you. Friend groups use your separate account display name.</li>
            <li>Attendance starts as unconfirmed. StudyLoop shows a conservative range and does not collect location or share attendance with friends.</li>
            <li>Creating a local account sends your email and password to this computer’s StudyLoop API. It stores your email, a salted password hash, and a consent record in MongoDB. Study data stays in this browser until you manually choose Back up.</li>
            <li>A manual backup goes to the MongoDB configured for this API in <code>.env</code>. It includes study data, timetable, attendance, portal baselines, and personal assessments, but not coach chat history. That URI can point outside this computer, so keep it local for this prototype.</li>
            <li>AI is optional. If configured, checking the sharing box and submitting a Coach request sends the selected timetable, your question, and availability details to the configured Gemini or OpenAI service. A separate checkbox is required before sending marks, attendance ranges, missed-class/recovery guidance, or assessment titles and dates as study context. Uploaded timetable images or PDFs are sent only when you choose the AI reader. API use may incur charges under the configured account. StudyLoop does not save prompts on its server; chat history stays in this browser. The selected AI provider’s data handling applies.</li>
            <li>Anyone who can use this browser profile may be able to view the saved data. Export or delete it from Settings.</li>
            <li>If you manually install and connect the optional Chrome extension, it can locally block configured top-level sites during screen or paper sessions. It does not save browsing history or page content, and it does not send browsing data to StudyLoop.</li>
            <li>Chrome remembers site access until you revoke it. The default mode asks for the blocked sites you choose; allow-only mode asks for all websites. Blocking rules run during active sessions and pause when the focus timer pauses.</li>
          </ul>
          <p className="consent-demo-note">This notice is for the local prototype only. It does not create an account or replace the full privacy and consent flow required before a real student pilot.</p>
          <label className="consent-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>I understand and consent to saving my StudyLoop demo profile, study records, attendance, and calendar entries in this browser.</span></label>
          <button className="start-button onboarding-continue" type="submit" form="local-profile-form" disabled={!accepted}><span>{consentAcceptedAt ? "Save profile and continue" : "Agree and continue"}</span>{consentAcceptedAt ? <Check size={18} /> : <ArrowRight size={18} />}</button>
          {consentAcceptedAt && <Link className="consent-review-link" to="/settings">Review data controls</Link>}
        </section>
      </div>
    </main>
  );
}
