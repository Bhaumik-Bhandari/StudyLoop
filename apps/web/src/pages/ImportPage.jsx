import { ArrowRight, Check, FileUp, Sparkles, Trash2, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { addMark, setAttendanceAnchor, setProfileFullName } from "../state/appSlice.js";
import { classifyImportRows as classify, getImportValue as get, normalizeImportDate as normalizeDate, personNameKey, readImportRows as readRows, rowStudentName } from "../lib/importRecords.js";

const MAX_FILES = 20;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const markTypes = ["Quiz", "Assignment", "Midterm", "Final exam", "Other"];
const newImportId = () => globalThis.crypto?.randomUUID?.() ?? `import-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const numberOf = (value) => {
  const match = String(value ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : NaN;
};

function ImportedRecordEditor({ file, row, index, subjects, profileName, updateRow }) {
  const subjectName = String(get(row, "subject", "course") || "Subject not found");
  const studentName = rowStudentName(row);
  const subjectValue = row._subjectId || subjects.find((subject) => subject.name.toLowerCase() === subjectName.trim().toLowerCase())?.id || "";
  const selectSubject = (event) => updateRow(file.id, index, "_subjectId", event.target.value);
  return <div className="import-data-row">
    <strong>{subjectName}</strong>
    {studentName && <small className={`import-row-identity${profileName && personNameKey(studentName) === personNameKey(profileName) ? " is-match" : " is-excluded"}`}>Student: {studentName} · {profileName && personNameKey(studentName) === personNameKey(profileName) ? "matched" : profileName ? "excluded" : "set your profile name to match"}</small>}
    <label className="form-field"><span>Match subject</span><select value={subjectValue} onChange={selectSubject}><option value="">Choose subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
    {file.kind === "marks" ? <div className="import-edit-fields">
      <label className="form-field"><span>Assessment type</span><select value={markTypes.find((type) => type.toLowerCase() === String(get(row, "type", "assessment", "exam type")).trim().toLowerCase()) ?? "Other"} onChange={(event) => updateRow(file.id, index, "type", event.target.value)}>{markTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
      <label className="form-field"><span>Score</span><input type="number" min="0" step="0.5" value={get(row, "score", "marks", "marks obtained", "obtained marks", "obtained")} onChange={(event) => updateRow(file.id, index, "score", event.target.value)} /></label>
      <label className="form-field"><span>Total</span><input type="number" min="0.5" step="0.5" value={get(row, "total", "maximum", "max marks", "out of")} onChange={(event) => updateRow(file.id, index, "total", event.target.value)} /></label>
      <label className="form-field"><span>Date</span><input type="date" value={normalizeDate(get(row, "date", "exam date", "assessment date"))} onChange={(event) => updateRow(file.id, index, "date", event.target.value)} /></label>
      <label className="form-field"><span>Title</span><input maxLength="60" value={get(row, "title", "assessment name", "exam", "quiz")} onChange={(event) => updateRow(file.id, index, "title", event.target.value)} /></label>
    </div> : <div className="import-edit-fields">
      <label className="form-field"><span>Attended</span><input type="number" min="0" step="1" value={get(row, "attended", "classes attended", "no of classes attended", "present", "present classes")} onChange={(event) => updateRow(file.id, index, "attended", event.target.value)} /></label>
      <label className="form-field"><span>Classes held</span><input type="number" min="1" step="1" value={get(row, "held", "total", "total classes", "classes held", "total classes conducted", "conducted")} onChange={(event) => updateRow(file.id, index, "held", event.target.value)} /></label>
      <label className="form-field"><span>Portal date</span><input type="date" value={normalizeDate(get(row, "as of date", "date", "updated"))} onChange={(event) => updateRow(file.id, index, "date", event.target.value)} /></label>
    </div>}
  </div>;
}

export default function ImportPage() {
  const dispatch = useDispatch();
  const inputRef = useRef(null);
  const { subjects, attendanceAnchors, profile } = useSelector((state) => state.app);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nameApplied, setNameApplied] = useState(false);
  const [expandedFiles, setExpandedFiles] = useState(() => new Set());
  const rowsToImport = useMemo(() => files.filter((file) => ["marks", "attendance"].includes(file.kind)).flatMap((file) => file.rows.map((row, index) => ({ file, row, index }))), [files]);
  const namedDataRows = files.flatMap((file) => ["marks", "attendance"].includes(file.kind) ? file.rows.map((row) => ({ file, row, name: rowStudentName(row) })).filter((item) => item.name) : []);
  const detectedNames = [...new Set([...namedDataRows.map((item) => item.name), ...files.filter((file) => file.kind === "name").flatMap((file) => file.rows.map((row) => String(get(row, "student name", "full name", "name")).trim())).filter(Boolean)])];
  const privateProfileName = String(profile.fullName ?? "").trim();
  const nameCandidate = detectedNames.find((value) => personNameKey(value) === personNameKey(privateProfileName)) ?? detectedNames[0];
  const nameMismatch = Boolean(detectedNames.length && privateProfileName && !detectedNames.some((value) => personNameKey(value) === personNameKey(privateProfileName)));
  const nameMatches = Boolean(privateProfileName && detectedNames.length && !nameMismatch);
  const matchingNameRows = namedDataRows.filter(({ name }) => privateProfileName && personNameKey(name) === personNameKey(privateProfileName)).length;
  const excludedNameRows = privateProfileName ? namedDataRows.length - matchingNameRows : 0;
  const canSaveDetectedName = Boolean(nameCandidate && namedDataRows.length === 0);

  const chooseFiles = async (selected) => {
    setError(""); setNotice("");
    if (files.length + selected.length > MAX_FILES) { setError(`Choose up to ${MAX_FILES} files at a time.`); return; }
    setBusy(true);
    const added = [];
    for (const file of selected) {
      if (file.size > MAX_FILE_BYTES) { added.push({ id: newImportId(), name: file.name, error: "Each file must be 5 MB or smaller." }); continue; }
      try {
        const rows = await readRows(file);
        added.push({ id: newImportId(), name: file.name, kind: classify(rows, file.name), rows: rows.slice(0, 500), originalCount: rows.length });
      } catch (readError) {
        added.push({ id: newImportId(), name: file.name, error: readError.message });
      }
    }
    setFiles((current) => [...current, ...added]);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const updateKind = (id, kind) => setFiles((current) => current.map((file) => file.id === id ? { ...file, kind } : file));
  const updateRow = (fileId, rowIndex, key, value) => setFiles((current) => current.map((file) => file.id === fileId ? { ...file, rows: file.rows.map((row, index) => index === rowIndex ? { ...row, [key]: value } : row) } : file));

  const saveRecords = () => {
    if (namedDataRows.length && !privateProfileName) {
      setError("This file has individual student names. Add your real name under Study profile first so StudyLoop can import only your matching rows.");
      return;
    }
    if (detectedNames.length && (!privateProfileName || nameMismatch) && !window.confirm(!privateProfileName
      ? `No real name is saved in your StudyLoop profile. The imported document says “${detectedNames.join(" / ")}”. Check that these records belong to you before continuing.`
      : `The imported document name (${detectedNames.join(" / ")}) does not match your private profile name (${privateProfileName}). Check that these records belong to you before continuing.`)) return;
    const replacesPortalBaseline = files.some((file) => file.kind === "attendance" && file.rows.some((row) => {
      const subject = subjects.find((item) => item.id === row._subjectId) ?? subjects.find((item) => item.name.toLowerCase() === String(get(row, "subject", "course")).trim().toLowerCase());
      return subject && attendanceAnchors.some((anchor) => anchor.subjectId === subject.id);
    }));
    if (replacesPortalBaseline && !window.confirm("At least one imported attendance total matches a subject that already has a portal baseline. Saving will replace that subject’s current baseline. Continue?")) return;
    let savedMarks = 0, savedAttendance = 0;
    const consumed = new Map();
    for (const file of files) {
      if (file.kind === "marks") for (const [index, row] of file.rows.entries()) {
        const rowName = rowStudentName(row);
        if (rowName && personNameKey(rowName) !== personNameKey(privateProfileName)) continue;
        const subject = subjects.find((item) => item.id === row._subjectId) ?? subjects.find((item) => item.name.toLowerCase() === String(get(row, "subject", "course")).trim().toLowerCase());
        const score = numberOf(get(row, "score", "marks", "marks obtained", "obtained marks", "obtained"));
        const total = numberOf(get(row, "total", "maximum", "max marks", "out of"));
        const date = normalizeDate(get(row, "date", "exam date", "assessment date"));
        if (!subject || !Number.isFinite(score) || !Number.isFinite(total) || score < 0 || total <= 0 || score > total || !date) continue;
        const sourceType = String(get(row, "type", "assessment", "exam type")).trim().toLowerCase();
        const type = markTypes.find((value) => value.toLowerCase() === sourceType) ?? "Other";
        dispatch(addMark({ subjectId: subject.id, type, title: String(get(row, "title", "assessment name", "exam", "quiz") || "Imported result").slice(0, 60), score, total, date }));
        savedMarks += 1;
        if (!consumed.has(file.id)) consumed.set(file.id, new Set());
        consumed.get(file.id).add(index);
      }
      if (file.kind === "attendance") for (const [index, row] of file.rows.entries()) {
        const rowName = rowStudentName(row);
        if (rowName && personNameKey(rowName) !== personNameKey(privateProfileName)) continue;
        const subject = subjects.find((item) => item.id === row._subjectId) ?? subjects.find((item) => item.name.toLowerCase() === String(get(row, "subject", "course")).trim().toLowerCase());
        const attended = numberOf(get(row, "attended", "classes attended", "no of classes attended", "present", "present classes"));
        const held = numberOf(get(row, "held", "total", "total classes", "classes held", "total classes conducted", "conducted"));
        const asOfDate = normalizeDate(get(row, "as of date", "date", "updated"));
        if (!subject || !Number.isInteger(attended) || !Number.isInteger(held) || attended < 0 || held < attended || held <= 0 || !asOfDate) continue;
        dispatch(setAttendanceAnchor({ subjectId: subject.id, anchor: { subjectId: subject.id, attended, held, asOfDate } }));
        savedAttendance += 1;
        if (!consumed.has(file.id)) consumed.set(file.id, new Set());
        consumed.get(file.id).add(index);
      }
    }
    setNotice(`Saved ${savedMarks} mark${savedMarks === 1 ? "" : "s"} and ${savedAttendance} attendance baseline${savedAttendance === 1 ? "" : "s"}. Check both pages to review them.`);
    setFiles((current) => current.flatMap((file) => {
      const removed = consumed.get(file.id);
      if (!removed) return [file];
      const remaining = file.rows.filter((_, index) => !removed.has(index));
      return remaining.length ? [{ ...file, rows: remaining, originalCount: remaining.length }] : [];
    }));
  };

  const savePrivateName = () => {
    const nextName = String(nameCandidate ?? "").trim().slice(0, 80);
    if (!nextName || !window.confirm(`Save “${nextName}” as your private real name for matching imported records? This stays in this browser and does not change the name shown to friends.`)) return;
    dispatch(setProfileFullName(nextName));
    setNotice("Private real name saved in this browser profile.");
    setNameApplied(true);
  };

  const validRecordCount = rowsToImport.filter(({ file, row }) => {
    const rowName = rowStudentName(row);
    if (rowName && (!privateProfileName || personNameKey(rowName) !== personNameKey(privateProfileName))) return false;
    const subject = subjects.find((item) => item.id === row._subjectId) ?? subjects.find((item) => item.name.toLowerCase() === String(get(row, "subject", "course")).trim().toLowerCase());
    if (!subject) return false;
    if (file.kind === "marks") { const score = numberOf(get(row, "score", "marks", "marks obtained", "obtained marks", "obtained")); const total = numberOf(get(row, "total", "maximum", "max marks", "out of")); return Number.isFinite(score) && Number.isFinite(total) && score >= 0 && total > 0 && score <= total && Boolean(normalizeDate(get(row, "date", "exam date", "assessment date"))); }
    const attended = numberOf(get(row, "attended", "classes attended", "no of classes attended", "present", "present classes")); const held = numberOf(get(row, "held", "total", "total classes", "classes held", "total classes conducted", "conducted")); return Number.isInteger(attended) && Number.isInteger(held) && attended >= 0 && held >= attended && held > 0 && Boolean(normalizeDate(get(row, "as of date", "date", "updated")));
  }).length;

  return <main className="content-page import-page">
    <header className="content-intro"><p className="eyebrow">PRIVATE FILE INTAKE</p><h1>Bring your study records in.</h1><p>Add several supported files at once. StudyLoop reads them in this browser, suggests where each belongs, and waits for your review before saving any record.</p></header>
    <section className="editor-panel import-drop-panel"><div className="import-icon"><FileUp size={22} /></div><div><h2>Upload records</h2><p>Supported here: CSV, TSV, JSON, or TXT · up to 20 files · 5 MB each. Files are read locally and are not uploaded.</p></div><input ref={inputRef} type="file" multiple accept=".csv,.tsv,.json,.txt,text/csv,text/plain,application/json" onChange={(event) => void chooseFiles([...event.target.files])} /><button className="primary-action" type="button" disabled={busy} onClick={() => inputRef.current?.click()}><Upload size={16} />{busy ? "Reading files…" : "Choose files"}</button></section>
    {subjects.length === 0 && <div className="import-warning"><strong>Add subjects first</strong><p>Marks and attendance need a subject to attach to. Add them on the Subjects page, then return here.</p><Link to="/subjects">Open subjects <ArrowRight size={14} /></Link></div>}
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="account-message" role="status">{notice}</p>}
    {files.length > 0 && <section className="import-results" aria-labelledby="import-review-title"><div className="records-heading"><div><p className="eyebrow">REVIEW BEFORE SAVING</p><h2 id="import-review-title">{files.length} file{files.length === 1 ? "" : "s"} ready</h2></div><button className="quiet-action" type="button" onClick={() => setFiles([])}><Trash2 size={14} />Clear all</button></div>
      <div className="import-file-list">{files.map((file) => <article className="editor-panel import-file-card" key={file.id}><div className="import-file-heading"><div><strong>{file.name}</strong><small>{file.error || `${file.originalCount} row${file.originalCount === 1 ? "" : "s"} · read on this device${file.originalCount > 500 ? " · first 500 rows loaded" : ""}`}</small></div><button className="icon-action danger-action" type="button" onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))} aria-label={`Remove ${file.name}`}><Trash2 size={15} /></button></div>{!file.error && <><label className="form-field"><span>Suggested destination</span><select value={file.kind} onChange={(event) => updateKind(file.id, event.target.value)}><option value="marks">Marks</option><option value="attendance">Attendance baseline</option><option value="name">Private profile name</option><option value="review">Other / review manually</option></select></label>{file.kind === "marks" || file.kind === "attendance" ? <div className="import-row-list">{(expandedFiles.has(file.id) ? file.rows : file.rows.slice(0, 8)).map((row, index) => <ImportedRecordEditor key={`${file.id}-${index}`} file={file} row={row} index={index} subjects={subjects} profileName={privateProfileName} updateRow={updateRow} />)}{file.rows.length > 8 && <button className="quiet-action" type="button" onClick={() => setExpandedFiles((current) => { const next = new Set(current); if (next.has(file.id)) next.delete(file.id); else next.add(file.id); return next; })}>{expandedFiles.has(file.id) ? "Show fewer rows" : `Review all ${file.rows.length} rows`}</button>}</div> : file.kind === "name" ? <p className="import-hint">Found a possible student name: <strong>{String(file.rows.map((row) => get(row, "student name", "full name", "name")).find(Boolean) || "").trim()}</strong>. This remains private and is only saved after confirmation.</p> : <p className="import-hint">No destination was confidently identified. Change the destination above or use the Coach page for timetable files.</p>}</>}</article>)}</div>
      {nameCandidate && <div className="import-name-row"><p>{namedDataRows.length ? `${detectedNames.length} distinct student name${detectedNames.length === 1 ? "" : "s"} found in the records. ${nameMatches ? `Your profile name matches; ${excludedNameRows} rows for other names will be excluded.` : privateProfileName ? "No document row matches your profile name; these records will not be imported." : "Set your private real name before importing named rows."}` : <>Detected document name: <strong>{nameCandidate}</strong>. {nameMatches ? "It matches your private profile name." : privateProfileName ? "It differs from your private profile name." : "You can save it as your private name after confirming."}</>}</p>{canSaveDetectedName && <button className="secondary-action" type="button" disabled={nameApplied || nameMatches} onClick={savePrivateName}><Check size={15} />{nameMatches ? "Name matches your profile" : nameApplied ? "Private name saved" : "Use as my private real name"}</button>}{namedDataRows.length > 0 && !privateProfileName && <Link className="secondary-action" to="/onboarding">Set your private name</Link>}</div>}
      {rowsToImport.length > 0 && <div className="import-save-row"><p>{validRecordCount} valid record{validRecordCount === 1 ? "" : "s"} will be added. {excludedNameRows ? `${excludedNameRows} rows for other names are excluded. ` : ""}Invalid or unreviewed rows stay in review.</p><button className="primary-action" type="button" disabled={!validRecordCount} onClick={saveRecords}>Save reviewed records <ArrowRight size={15} /></button></div>}
    </section>}
    <aside className="import-note"><Sparkles size={17} /><div><strong>Have a timetable scan?</strong><p>The Coach page can read timetable PDFs and images using the configured AI provider after a separate opt-in. Scanned marks and attendance documents are not read here yet; use a local CSV, JSON, TXT file or enter those values manually.</p><Link to="/coach">Open timetable tools <ArrowRight size={14} /></Link></div></aside>
  </main>;
}
