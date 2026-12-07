// career-ops' web New application kit (web/src/app/api/application-kit/route.ts, application-kit-contract.mjs): the
// model's JSON read the way upstream reads it (extractJson), bounded the way its contract bounds it, and the answers
// written out as the Form answers draft the application row already shows.

export const OUTREACH_FIELDS = [
  { key: "linkedinRecruiterNote", label: "LinkedIn note to the recruiter" },
  { key: "linkedinHiringManagerMessage", label: "LinkedIn message to the hiring manager" },
  { key: "referralRequestMessage", label: "Referral request" },
  { key: "hiringManagerColdEmailSubject", label: "Cold email to the hiring manager — subject" },
  { key: "hiringManagerColdEmail", label: "Cold email to the hiring manager" },
  { key: "postApplicationEmailSubject", label: "After-applying email — subject" },
  { key: "postApplicationEmail", label: "After-applying email" },
] as const;
export type OutreachKey = (typeof OUTREACH_FIELDS)[number]["key"];

export interface KitAnswer { question: string; answer: string; needsConfirmation: boolean }
export interface Kit {
  company: string; role: string; fitSummary: string; matchScore: number | null; gaps: string[];
  answers: KitAnswer[]; coverLetter: string; tailoredCvMarkdown: string; outreach: Record<OutreachKey, string>;
}

/** upstream extractJson: the whole text, a fenced block, or the outermost braces. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try { return JSON.parse(trimmed); } catch { /* next */ }
  const codeBlock = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlock) { try { return JSON.parse(codeBlock[1]); } catch { /* next */ } }
  const first = trimmed.indexOf("{"), last = trimmed.lastIndexOf("}");
  if (first !== -1 && last > first) { try { return JSON.parse(trimmed.slice(first, last + 1)); } catch { /* none */ } }
  return null;
}

/** upstream normalizeMatchScore: an absent score stays null, never a fake zero. */
export const normalizeMatchScore = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.min(5, Math.max(0, v)) : null);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** The kit, or null when the answer holds no JSON object. Bounds follow application-kit-contract.mjs. */
export function parseKit(text: string): Kit | null {
  const j = extractJson(text);
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  const o = j as Record<string, unknown>;
  const out = (o.outreach && typeof o.outreach === "object" ? o.outreach : {}) as Record<string, unknown>;
  return {
    company: str(o.company, 200), role: str(o.role, 200), fitSummary: str(o.fitSummary, 4000), matchScore: normalizeMatchScore(o.matchScore),
    gaps: Array.isArray(o.gaps) ? o.gaps.filter((g): g is string => typeof g === "string").slice(0, 30) : [],
    answers: (Array.isArray(o.answers) ? o.answers : []).slice(0, 100).flatMap((a) => (a && typeof a === "object" ? [{ question: str((a as Record<string, unknown>).question, 4000), answer: str((a as Record<string, unknown>).answer, 20_000), needsConfirmation: (a as Record<string, unknown>).needsConfirmation === true }] : [])).filter((a) => a.question || a.answer),
    coverLetter: str(o.coverLetter, 40_000), tailoredCvMarkdown: str(o.tailoredCvMarkdown, 60_000),
    outreach: Object.fromEntries(OUTREACH_FIELDS.map((f) => [f.key, str(out[f.key], 20_000)])) as Record<OutreachKey, string>,
  };
}

/** The answers as the Form answers draft (the same shape the answers mode writes). */
export function answersMarkdown(company: string, role: string, answers: KitAnswer[]): string {
  return [`## Responses for ${company} — ${role}`, "", ...answers.flatMap((a, i) => [`### ${i + 1}. ${a.question}`, `> ${a.answer.replace(/\n/g, "\n> ")}${a.needsConfirmation ? "\n\n_Needs your confirmation._" : ""}`, ""])].join("\n").trim();
}
