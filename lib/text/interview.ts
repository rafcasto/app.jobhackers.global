import type { TextDef } from "./types";

// The Interview kit. Step names are in ./steps.
// Fragments of one sentence are separate texts, because a link or a live number sits between them.
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const INTERVIEW_TEXT = {
  "interview.move-it-forward-with-the": t("Interview kit, text, part of a sentence", "Move it forward with the", 50),
  "interview.or-a-reply-suggestion": t("Interview kit, text, part of a sentence", "or a reply suggestion.", 50),
  "interview.status-select": t("Interview kit, link", "status select", 40),
  "interview.in-conversation": t("Interview kit, text", "In conversation", 40),
  "interview.no-conversations-yet": t("Interview kit, heading", "No conversations yet", 50),
  "interview.roles-show-up-here-once-a": t("Interview kit, text", "Roles show up here once a company responds.", 80),
  "interview.got-an-offer-close-the-deal": t("Interview kit, link", "Got an offer? Close the deal →", 60),
  "interview.stories.interview-prep-picks-which-story-answers": t("STAR stories, text, part of a sentence", "Interview prep picks which story answers which question for", 110),
  "interview.stories.this-role": t("STAR stories, text, part of a sentence", "this role", 30),
  "interview.stories.the-same-bank-serves-every-application": t("STAR stories, text, part of a sentence", "; the same bank serves every application. {{ask}}", 90),
  "interview.stories.loading": t("STAR stories, text", "Loading…", 30),
} as const satisfies Record<string, TextDef>;
