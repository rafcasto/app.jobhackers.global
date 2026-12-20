import { parse as parseYaml } from "yaml";
import { machineSummarySection } from "./evaluation";
import { marketOf } from "./market";
import type { ApplicationState } from "./stages";
import type { Application } from "./types";

// A create-a-role pitch (career-ops' gambit, modes/gambit.md): a role the company has NOT posted. It enters like any job
// — Triage (Inbox) → Evaluate (the gambit report, Evaluated or SKIP from its `recommend`) → Application kit → "I sent
// the pitch" → Speculative. career-ops never writes Speculative for a pitch that hasn't been sent.

export const PITCH_SOURCE = "gambit";
export const PITCH_ADDED_NOTE = "Create-a-role pitch (gambit)";
export const PITCH_SENT_NOTE = "Pitch sent (gambit)";

export const isPitch = (a: Pick<Application, "source"> | null | undefined) => a?.source === PITCH_SOURCE;

/** A new pitch row: in the inbox, no posting (career-ops: the URL stays empty — it's the dedup key), no quick score. */
export function newPitchRow(company: string, role: string, today: string) {
  const base = { company: company.trim().slice(0, 200), role: role.trim().slice(0, 200) || "Create-a-role pitch", url: "", source: PITCH_SOURCE };
  return {
    ...base, market: marketOf({ ...base, state: "discovered" }), industry: "", score: null, state: "discovered" as const,
    stateAt: today, discoveredAt: today, appliedAt: null, discardReason: null, notes: "", updatedAt: Date.now(),
  };
}

export type Recommend = "send" | "hold" | "skip";
/** The gambit Machine Summary's `recommend` (the app's parser drops it, so it's read here). Null when absent. */
export function readRecommend(report: string): Recommend | null {
  const at = report.search(/^##[ \t]*Machine Summary/im);
  if (at < 0) return null;
  const m = report.slice(at).match(/^\s*recommend:\s*["']?(send|hold|skip)\b/im);
  return m ? (m[1].toLowerCase() as Recommend) : null;
}
/** gambit Step 9's tracker table: send and hold → Evaluated (nothing is sent yet), skip → SKIP. */
export const recommendStatus = (r: Recommend): ApplicationState => (r === "skip" ? "skip" : "evaluated");
export const recommendNote = (r: Recommend) => `gambit: recommend ${r}`;

/** A gambit report, by its header (modes/gambit.md Step 9). */
export const hasGambitReport = (raw: string) => /^# Gambit: /m.test(String(raw ?? ""));

/** Where a gambit run leaves the row: a row still in the inbox moves by `recommend`; one further along keeps its state. */
export function gambitTarget(state: ApplicationState, r: Recommend): ApplicationState {
  return state === "discovered" ? recommendStatus(r) : state;
}

/** "I sent the pitch": Evaluated → Speculative, and only from Evaluated (career-ops: `--expect-status Evaluated`). */
export function pitchSent(app: Pick<Application, "state" | "source">): { from: ApplicationState; to: ApplicationState } | null {
  return isPitch(app) && app.state === "evaluated" ? { from: "evaluated", to: "speculative" } : null;
}

/** The member's message to the gambit evaluation: the company and the role idea, and any pitch already drafted. */
export function gambitMessage(row: Pick<Application, "company" | "role" | "notes" | "email">, today: string): string {
  return [
    `Today: ${today}.`,
    `Company: ${row.company}`,
    `Role idea: ${row.role && row.role !== "Create-a-role pitch" ? row.role : "(none given — diagnose it)"}`,
    row.notes?.trim() ? `Notes from the member:\n${row.notes.trim().slice(0, 4_000)}` : "",
    row.email?.trim() ? `A pitch the member drafted earlier with the Career tool (context only):\n${row.email.trim().slice(0, 8_000)}` : "",
  ].filter(Boolean).join("\n\n");
}

// The Evaluate card's For / Against for a pitch, read from the gambit report — no new AI output. gambit's Machine Summary
// has no strengths or gaps; it has the need (top_gap), the decision-maker, stage and comp, and section E grades the three
// legs of Step 8's gate. Strong legs read as For, weak ones as Against; a weak evidenced need (a SKIP) is a blocker.

export interface PitchLeg { leg: "a" | "b" | "c"; strong: boolean; text: string }
const LEG_NAME = { a: "Evidenced need", b: "Fit", c: "Decision-maker" } as const;
const WEAK = /\b(weak|fail\w*|not|no|missing|unclear|partial\w*|thin|unproven|unknown|none)\b|❌|✗|⚠/i;
const STRONG = /\b(strong|holds?|pass\w*|yes|met|clear|evidenced|cited|found)\b|✅|✓/i;

/** Section E's three legs, as the instructions ask for them (`- (a) Evidenced need — strong: …`); tolerant of drift. */
export function pitchLegs(report: string): PitchLeg[] {
  const e = String(report ?? "").match(/^##[ \t]*E\)[^\n]*\n([\s\S]*?)(?=^##[ \t]|(?![\s\S]))/m)?.[1] ?? "";
  const out: PitchLeg[] = [];
  for (const line of e.split("\n")) {
    const m = line.match(/^\s*(?:[-*]|\d+\.)?\s*(?:\*\*)?\(?([abc])\)\s*(.+)$/i);
    if (!m) continue;
    const leg = m[1].toLowerCase() as PitchLeg["leg"];
    if (out.some((l) => l.leg === leg)) continue;
    const body = m[2].replace(/\*\*/g, "").trim();
    const graded = body.match(/[—–:-]\s*(strong|weak)\b\s*[:—–-]?\s*(.*)$/i);
    const strong = graded ? graded[1].toLowerCase() === "strong" : !WEAK.test(body) && STRONG.test(body);
    const why = (graded ? graded[2] : body.replace(/^[^—–:]*[—–:]\s*/, "")).trim();
    out.push({ leg, strong, text: why ? `${LEG_NAME[leg]}: ${why}` : LEG_NAME[leg] });
  }
  return out;
}

/** gambit's own Machine Summary keys (the shared parser drops them). */
export function pitchSummary(report: string): { topGap: string; decisionMaker: string; stage: string; comp: string } | null {
  const fence = machineSummarySection(report).match(/```(?:yaml)?\s*\n([\s\S]*?)\n\s*```/)?.[1];
  if (!fence) return null;
  let raw: unknown;
  try { raw = parseYaml(fence, { strict: false, uniqueKeys: false }); } catch { return null; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === "string" || typeof r[k] === "number" ? String(r[k]).trim() : "");
  return { topGap: str("top_gap"), decisionMaker: str("decision_maker"), stage: str("stage"), comp: str("comp_estimate") };
}

/** For / Against / facts for a pitch's Evaluate card. Legs win; the summary fills in when a leg wasn't written. */
export function pitchReasons(report: string): { facts: string[]; pros: string[]; cons: { text: string; blocker: boolean }[] } {
  const s = pitchSummary(report), legs = pitchLegs(report), recommend = readRecommend(report);
  const has = (leg: PitchLeg["leg"]) => legs.some((l) => l.leg === leg);
  const pros = legs.filter((l) => l.strong).map((l) => l.text);
  const cons = legs.filter((l) => !l.strong).map((l) => ({ text: l.text, blocker: l.leg === "a" }));
  if (s?.topGap && !has("a") && recommend !== "skip") pros.push(`Need: ${s.topGap}`);
  if (recommend === "skip" && !has("a")) cons.unshift({ text: "No evidenced need", blocker: true });
  if (s?.decisionMaker && !has("c")) pros.push(`Decision-maker: ${s.decisionMaker}`);
  return { facts: [s?.stage, s?.comp].filter((x): x is string => !!x), pros, cons };
}
