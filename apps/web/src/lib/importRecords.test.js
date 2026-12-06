import test from "node:test";
import assert from "node:assert/strict";
import { classifyImportRows, normalizeImportDate, parseDelimited, personNameKey, readImportRows, rowStudentName } from "./importRecords.js";

test("automatic file routing recognizes mark and attendance columns", () => {
  assert.equal(classifyImportRows([{ Subject: "Maths", Score: "8", Maximum: "10" }], "upload.csv"), "marks");
  assert.equal(classifyImportRows([{ Subject: "Maths", "Classes Attended": "18", "Total Classes": "20" }], "upload.csv"), "attendance");
  assert.equal(classifyImportRows([{ full_name: "A Student" }], "people.json"), "name");
});

test("CSV parsing preserves quoted separators and rejects malformed rows", () => {
  const parsed = parseDelimited('Subject,Title,Score,Total\nMaths,"Unit 2, Quiz",8,10\n');
  assert.equal(parsed[0].Title, "Unit 2, Quiz");
  assert.throws(() => parseDelimited('Name,Score\n"A Student,8\n'), /unclosed quoted value/);
  assert.throws(() => parseDelimited("Name,Score\nA,8\nA,9\n".replace("Name,Score", "Name,name")), /headers must be unique/);
});

test("JSON mark envelopes inherit the document student name for safe matching", async () => {
  const rows = await readImportRows({ name: "results.json", text: async () => JSON.stringify({ studentName: "José Rao", marks: [{ subject: "Maths", score: 8, total: 10 }] }) });
  assert.equal(classifyImportRows(rows, "results.json"), "marks");
  assert.equal(rowStudentName(rows[0]), "José Rao");
  assert.equal(personNameKey("Jose\u0301 Rao"), personNameKey("José Rao"));
});

test("TXT score and attendance fractions normalize into importable values", async () => {
  const marks = await readImportRows({ name: "quiz.txt", text: async () => "Subject: Physics\nStudent: Mira Sen\nScore: 7/10\nDate: 2026-12-05" });
  const attendance = await readImportRows({ name: "attendance.txt", text: async () => "Subject: Physics\nStudent: Mira Sen\nAttendance: 18/20\nDate: 2026-12-05" });
  assert.equal(classifyImportRows(marks, "quiz.txt"), "marks");
  assert.equal(classifyImportRows(attendance, "attendance.txt"), "attendance");
  assert.equal(normalizeImportDate("2026-12-05"), "2026-12-05");
  assert.equal(normalizeImportDate("2026-02-30"), "");
});
