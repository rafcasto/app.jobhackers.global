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
