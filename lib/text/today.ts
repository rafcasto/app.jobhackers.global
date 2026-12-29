import type { TextDef } from "./types";

// Today.
// Fragments of one sentence are separate texts, because a link or a live number sits between them.
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const TODAY_TEXT = {
  "today.draft": t("Today, button", "Draft", 20),
  "today.log": t("Today, button", "Log", 20),
  "today.answer": t("Today, button", "Answer", 30),
  "today.loading": t("Today, text", "Loading…", 30),
  "today.a-clean-slate": t("Today, heading", "A clean slate", 40),
  "today.youre-all-caught-up": t("Today, heading", "You're all caught up.", 50),
  "today.bring-in-your-cv-and-linkedin": t("Today, text", "Bring in your CV and LinkedIn so your profile fills itself, then paste the first posting you're about to apply to.", 190),
  "today.every-follow-up-is-sent-or": t("Today, text", "Every follow-up is sent or not yet owed, every reply answered, no fresh matches waiting, every evaluated role at 4.0 or more applied to.", 220),
  "today.import-my-cv-linkedin": t("Today, link", "Import my CV & LinkedIn", 50),
  "today.open-your-true-north": t("Today, link", "Open your True North", 40),
  "today.open-pipeline": t("Today, link", "Open pipeline", 40),
  "today.marked-done-for-today": t("Today, text, part of a sentence", "Marked done for today.", 50),
  "today.undo": t("Today, button", "Undo", 20),
  "today.youre-all-caught-up-2": t("Today, heading", "You're all caught up", 50),
  "today.nothing-left-to-chase-answer-or": t("Today, text", "Nothing left to chase, answer or decide today. {{number}} marked done; anything that still needs you comes back tomorrow.", 200),
  "today.show-them-again": t("Today, button", "Show them again", 40),
  "today.to-do": t("Today, text", "To do", 20),
  "today.open-follow-ups": t("Today, link", "Open follow-ups →", 40),
  "today.marked-done-today": t("Today, text, part of a sentence", "marked done today.", 40),
  "today.take-homes-turn-red-inside-hours": t("Today, text", "Take-homes turn red inside {{hours}} hours. Record the submission on the application once it’s in.", 160),
  "today.closing-dates-come-from-an-evaluated": t("Today, text", "Closing dates come from an evaluated role’s notes (“closes Oct 22”, “deadline 2026-10-22”) or its saved posting, within 7 days.", 210),
  "today.re-score-the-score-was-set": t("Today, text", "Re-score: the score was set against what your profile said then. Evaluate again where the change matters — nothing is re-scored for you.", 220),
  "today.couldnt-read-a-closing-date-write": t("Today, text", "Couldn’t read a closing date: {{list}}. Write it as 2026-10-22 or Oct 22, 2026.", 140),
  "today.no-fresh-matches-yet": t("Today, text", "No fresh matches — yet", 50),
  "today.this-week": t("Today, text, part of a sentence", "this week", 30),
  "today.find-new-roles": t("Today, text", "Find new roles", 40),
  "today.done-for-today-it-comes-back": t("Today, hint on hover", "Done for today. It comes back tomorrow if it still needs you.", 110),
} as const satisfies Record<string, TextDef>;
