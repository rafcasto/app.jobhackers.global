import type { TextDef } from "./types";

// The True North pages' own controls. Page, section and field wording is in ./sections.
// Fragments of one sentence are separate texts, because a link or a live number sits between them.
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const NORTH_TEXT = {
  "north.back-to-the-application": t("True North pages, link", "← Back to the application", 50),
  "north.pipeline": t("True North pages, label", "Pipeline", 30),
  "north.start-from-the-jobhackers-template": t("True North pages, button", "Start from the JobHackers template", 60),
  "north.using-your-type-here-only-to": t("True North pages, text", "Using your {{from}}. Type here only to use something else.", 100),
  "north.saving": t("True North pages, button", "Saving…", 30),
  "north.save": t("True North pages, button", "Save", 20),
  "north.saved": t("True North pages, text", "Saved", 20),
  "north.one-per-line": t("True North pages, example in the field", "One per line", 30),
  "north.of-sections": t("True North pages, text", "{{done}} of {{total}} sections", 60),
  "north.loading": t("True North pages, text", "Loading…", 30),
  "north.all-sections": t("True North pages, link", "All {{title}} sections", 50),
  "north.roles.how-this-reads": t("Target roles, text, part of a sentence", "How this reads", 40),
  "north.roles.save-to-read-it-again": t("Target roles, text, part of a sentence", "— save to read it again", 50),
  "north.roles.reading": t("Target roles, text, part of a sentence", "— reading…", 30),
  "north.roles.reading-your-archetypes": t("Target roles, text", "Reading your archetypes…", 50),
  "north.roles.nothing-read-yet": t("Target roles, text", "Nothing read yet.", 40),
  "north.roles.nothing-read-yet-save-and-this": t("Target roles, text", "Nothing read yet — save, and this fills in.", 80),
  "north.roles.read-without-the-ai-for-now": t("Target roles, text", "Read without the AI for now — the names alone. It will try again later.", 120),
  "north.companies.found-a-posting-the-scan-missed": t("Target companies, text", "Found a posting the scan missed?", 60),
  "north.companies.posting-url-https": t("Target companies, example in the field", "Posting URL — https://…", 50),
  "north.companies.company": t("Target companies, example in the field", "Company", 30),
  "north.companies.job-title": t("Target companies, example in the field", "Job title", 30),
  "north.companies.location-optional": t("Target companies, example in the field", "Location (optional)", 50),
  "north.companies.checking": t("Target companies, button", "Checking…", 30),
  "north.companies.check-coverage": t("Target companies, button", "Check coverage", 40),
  "north.companies.fix": t("Target companies, text", "Fix:", 20),
  "north.companies.find-boards-by-company-name": t("Target companies, text", "Find boards by company name", 60),
  "north.companies.paste-company-names-one-per-line": t("Target companies, text", "Paste company names, one per line (up to 20). Each is probed on Greenhouse, Ashby, Lever, Workable and SmartRecruiters; tick the ones to track.", 230),
  "north.companies.probing": t("Target companies, button", "Probing…", 30),
  "north.companies.find-boards": t("Target companies, button", "Find boards", 30),
  "north.companies.track-selected": t("Target companies, button", "Track selected", 40),
} as const satisfies Record<string, TextDef>;
