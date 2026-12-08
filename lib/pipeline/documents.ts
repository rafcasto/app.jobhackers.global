import type { Application } from "./types";
import { displayReport } from "./evaluation";
import { cvFileStem, type CvPayload, type PageFormat } from "../pdf/cvHtml";
import { applyEdits, buildStudioDoc, editsFor, parseBaseCv, sourceHash } from "./cvStudio";
import { documentDisplayTitle } from "./careerops/web/document-title.mjs";

// career-ops' web Documents and Preparation pages (web/src/app/documents, components/output-viewer.tsx) read files on
// disk: output/*.pdf (with the PDF manifest) and output/<company>/… plus interview-prep/*.md. Here the same material
// lives on the application rows, so this module lays the rows out as those files — same kinds, same titles, same
// `output/<company-slug>/…` paths — and upstream's own helpers (document-title.mjs, prep.mjs, vendored) do the rest.

/** upstream companySlug: lowercase tokens joined by "-" (the shape prep.mjs's matchesCompany accepts). */
export const companySlug = (name: string): string =>
  name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "company";

const when = (a: Application) => a.updatedAt ?? a.createdAt ?? 0;

/** The CV that prints for this row: the saved render payload with the CV Studio's edits, when they belong to it. */
export function printedPayload(app: Pick<Application, "cvPayload" | "cvStudioEdits">, masterCv: string): CvPayload | null {
  if (!app.cvPayload) return null;
  let payload: CvPayload;
  try { payload = JSON.parse(app.cvPayload) as CvPayload; } catch { return null; }
  const hash = sourceHash(app.cvPayload);
  try { return applyEdits(payload, buildStudioDoc(payload, parseBaseCv(masterCv), hash), editsFor(app.cvStudioEdits ?? null, hash)); } catch { return payload; }
}

// ---- Documents ---------------------------------------------------------------------------------------------------

export interface DocumentItem {
  id: string; appId: string; kind: "cv" | "cover"; company: string; role: string;
  title: string; filename: string; date: string | null; format: string | null; mtimeMs: number;
}

/** Upstream lists generated CVs and cover letters, newest first, tie-broken by filename. */
export function documentsFrom(apps: Application[], candidate: string): DocumentItem[] {
  const out: DocumentItem[] = [];
  for (const a of apps) {
    const base = { appId: a.id, company: a.company, role: a.role, mtimeMs: when(a) };
    if (a.cvPayload) {
      const filename = `${cvFileStem(candidate, a.company, a.cvPdfAt ?? "")}`.replace(/-$/, "") + ".pdf";
      out.push({ ...base, id: `${a.id}:cv`, kind: "cv", filename, date: a.cvPdfAt ?? null, format: (a.cvPdfFormat ?? "a4") as PageFormat, title: documentDisplayTitle({ kind: "cv", company: a.company, role: a.role, filename }).title });
    }
    if (a.coverLetter?.trim()) {
      const filename = `cover-${companySlug(a.company)}.md`;
      out.push({ ...base, id: `${a.id}:cover`, kind: "cover", filename, date: null, format: "text", title: documentDisplayTitle({ kind: "cover", company: a.company, role: a.role, filename }).title });
    }
  }
  return out.sort((x, y) => (x.mtimeMs !== y.mtimeMs ? y.mtimeMs - x.mtimeMs : x.filename.localeCompare(y.filename)));
}

// ---- Preparation -------------------------------------------------------------------------------------------------

export interface PrepFile { path: string; appId: string; kind: "md" | "pdf" | "text"; text: string | null; mtime: number }

/** Each saved draft on a row, as the file career-ops writes for it. */
const FILES: { field: keyof Application; name: string; read?: (s: string) => string }[] = [
  { field: "interviewPrep", name: "interview-prep.md" },
  { field: "interviewPlan", name: "interview-plan.md" },
  { field: "report", name: "evaluation.md", read: displayReport },
  { field: "research", name: "company-research.md" },
  { field: "tailoredCv", name: "tailored-cv.md" },
  { field: "coverLetter", name: "cover-letter.md" },
  { field: "answers", name: "application-answers.md" },
  { field: "email", name: "email.md" },
  { field: "practice", name: "practice.md" },
  { field: "debrief", name: "debrief.md" },
  { field: "redFlags", name: "red-flags.md" },
  { field: "offerPrep", name: "offer-prep.md" },
  { field: "salaryGap", name: "salary-gap.md" },
  { field: "jd", name: "job-description.md" },
];

/** output/<company-slug>/<role folder>/<file>: one folder per application, so two roles at one company never mix. */
export function preparationFiles(apps: Application[]): PrepFile[] {
  const out: PrepFile[] = [];
  const used = new Set<string>();
  for (const a of apps) {
    const role = companySlug(a.role || "role");
    let folder = `output/${companySlug(a.company)}/${typeof a.reportNum === "number" ? `${String(a.reportNum).padStart(3, "0")}-` : ""}${role}`;
    if (used.has(folder)) folder = `${folder}-${a.id.slice(0, 6).toLowerCase()}`;
    used.add(folder);
    const mtime = when(a);
    for (const f of FILES) {
      const v = a[f.field];
      if (typeof v === "string" && v.trim()) out.push({ path: `${folder}/${f.name}`, appId: a.id, kind: "md", text: f.read ? f.read(v) : v, mtime });
    }
    if (a.cvTex?.trim()) out.push({ path: `${folder}/cv-${companySlug(a.company)}.tex`, appId: a.id, kind: "text", text: a.cvTex, mtime });
    if (a.cvPayload) out.push({ path: `${folder}/cv-${companySlug(a.company)}.pdf`, appId: a.id, kind: "pdf", text: null, mtime });
  }
  return out;
}
