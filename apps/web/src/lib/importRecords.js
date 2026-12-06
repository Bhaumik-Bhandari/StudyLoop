const keyOf = (value) => String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

export const personNameKey = (value) => String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function getImportValue(row, ...keys) {
  const map = new Map(Object.entries(row).map(([key, value]) => [keyOf(key), value]));
  for (const key of keys) if (map.has(keyOf(key))) return map.get(keyOf(key));
  return "";
}

export function rowStudentName(row) {
  const explicit = String(getImportValue(row, "student name", "full name", "candidate name", "learner name", "student")).trim();
  if (explicit) return explicit;
  const keys = new Set(Object.keys(row).map(keyOf));
  const isStudyRecord = ["score", "marks", "obtained", "attended", "classesattended", "held", "totalclasses"].some((key) => keys.has(key));
  return isStudyRecord ? String(getImportValue(row, "name")).trim() : "";
}

export function parseDelimited(text, delimiter = ",") {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false, afterQuote = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (quoted) { quoted = false; afterQuote = true; }
      else if (!cell.trim() && !afterQuote) quoted = true;
      else throw new Error("This CSV/TSV file has a quote in an invalid place.");
    } else if (!quoted && char === delimiter) {
      row.push(cell.trim()); cell = ""; afterQuote = false;
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = []; cell = ""; afterQuote = false;
    } else if (afterQuote && !quoted && !/\s/.test(char)) {
      throw new Error("This CSV/TSV file has extra text after a quoted value.");
    } else if (!(afterQuote && !quoted)) cell += char;
  }
  if (quoted) throw new Error("This CSV/TSV file has an unclosed quoted value.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2) throw new Error("Add a header row and at least one data row.");
  const headers = rows.shift();
  if (headers.some((header) => !header)) throw new Error("Every CSV/TSV column needs a header.");
  if (new Set(headers.map(keyOf)).size !== headers.length) throw new Error("CSV/TSV column headers must be unique.");
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

export function classifyImportRows(rows, filename = "") {
  const first = rows[0] ?? {};
  const keys = new Set(Object.keys(first).map(keyOf));
  const has = (...names) => names.some((name) => keys.has(keyOf(name)));
  if (has("score", "marks", "obtained", "obtained marks", "marks obtained") && has("total", "maximum", "max marks", "out of")) return "marks";
  if (has("attended", "classes attended", "present", "present classes", "classes present") && has("held", "total", "total classes", "classes held", "total classes conducted", "conducted")) return "attendance";
  if (has("full name", "student name", "name")) return "name";
  const file = String(filename ?? "").toLowerCase();
  if (file.includes("attendance")) return "attendance";
  if (file.includes("mark") || file.includes("result") || file.includes("quiz")) return "marks";
  return "review";
}

function rowsFromJson(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== "object") return [];
  const list = ["records", "results", "data", "marks", "attendance", "items"]
    .map((key) => parsed[key])
    .find(Array.isArray);
  if (list) {
    const parentName = getImportValue(parsed, "student name", "full name", "candidate name", "student");
    return list.filter((item) => item && typeof item === "object" && !Array.isArray(item))
      .map((item) => parentName && !rowStudentName(item) ? { ...item, studentName: parentName } : item);
  }
  return [parsed];
}

export async function readImportRows(file) {
  const text = await file.text();
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "json") {
    const rows = rowsFromJson(JSON.parse(text));
    if (!rows.length) throw new Error("No record rows were found in this JSON file.");
    return rows;
  }
  if (extension === "csv") return parseDelimited(text);
  if (extension === "tsv") return parseDelimited(text, "\t");
  if (extension === "txt") {
    const rows = text.split(/(?:\r?\n){2,}/).map((block) => {
      const row = {};
      for (const line of block.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
        const match = line.match(/^([^:]{2,60}):\s*(.+)$/);
        if (!match) continue;
        const key = match[1].trim();
        const fraction = match[2].match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
        const normalizedKey = keyOf(key);
        if (fraction && ["score", "marks", "marksobtained", "obtainedmarks"].includes(normalizedKey)) {
          row.score = fraction[1]; row.total = fraction[2];
        } else if (fraction && ["attendance", "classes", "attendancetotal"].includes(normalizedKey)) {
          row.attended = fraction[1]; row.held = fraction[2];
        } else row[key] = match[2].trim();
      }
      return Object.keys(row).length ? row : { note: block.trim() };
    }).filter((row) => Object.values(row).some((value) => String(value).trim()));
    if (!rows.length) throw new Error("This text file is empty.");
    return rows;
  }
  throw new Error("Use CSV, TSV, JSON, or TXT. Timetable PDFs and images can be reviewed on the Coach page.");
}

export function normalizeImportDate(value) {
  const text = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split("-").map(Number);
    const parsedKey = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
    return parsedKey === text ? text : "";
  }
  const parsed = new Date(text);
  return Number.isFinite(parsed.getTime()) ? `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}` : "";
}
