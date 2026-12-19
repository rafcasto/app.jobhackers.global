import { useSyncExternalStore } from "react";
// The member's evaluation-options choice, remembered in this browser as career-ops' web UI remembers it
// (EVALUATION_STORAGE_KEY). The option list and the Essentials preset are upstream's own (evaluation-options.mjs).
import { ESSENTIAL_EVALUATION, EVALUATION_OPTIONS, EVALUATION_STORAGE_KEY, FULL_EVALUATION } from "@/lib/modes/careerops/evaluation-options.mjs";

export interface EvaluationOption { id: string; label: string; description: string; words: number }
/** Upstream's list, verbatim except "CV and LinkedIn suggestions": the portal leaves LinkedIn out of Block E. */
export const OPTIONS = (EVALUATION_OPTIONS as readonly EvaluationOption[]).map((o) => (o.id === "customization" ? { ...o, label: "CV suggestions" } : o));
export const FULL = FULL_EVALUATION as readonly string[];
export const ESSENTIALS = ESSENTIAL_EVALUATION as readonly string[];

export function loadScope(): string[] {
  if (typeof window === "undefined") return [...FULL];
  try {
    const v = JSON.parse(window.localStorage.getItem(EVALUATION_STORAGE_KEY) ?? "null");
    return Array.isArray(v) && v.every((x) => typeof x === "string" && FULL.includes(x)) ? FULL.filter((id) => v.includes(id)) : [...FULL];
  } catch { return [...FULL]; }
}
export function saveScope(sections: string[]) { try { window.localStorage.setItem(EVALUATION_STORAGE_KEY, JSON.stringify(sections)); } catch { /* private mode */ } }
export const isFull = (sections: readonly string[]) => sections.length === FULL.length;

// The choice as a React store: the server renders the full evaluation, the browser reads what it remembered.
const listeners = new Set<() => void>();
const FULL_KEY = FULL.join(",");
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useEvaluationScope(): [string[], (next: string[]) => void] {
  const key = useSyncExternalStore(subscribe, () => loadScope().join(","), () => FULL_KEY);
  const set = (next: string[]) => { saveScope(next); listeners.forEach((l) => l()); };
  return [key ? key.split(",") : [], set];
}
