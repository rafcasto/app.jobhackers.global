// The starter list: the companies Discover scans until the member has made the list their own. career-ops
// ships the same thing: onboarding writes portals.yml from templates/portals.example.yml, whose
// tracked_companies are switched on, and the member trims or grows the file from there.
//
// Taken from career-ops' templates/portals.example.yml (career-ops-hq/career-ops, MIT License,
// Copyright (c) 2026 Santiago Fernández de Valderrama). Of the 128 companies that template switches on, these
// are the ones our scanner reads (lib/posting/ats.ts): no `websearch` entries (only career-ops' agent can run
// those) and no vendors we have no feed for. Probed live on 2026-12-07: 53 of them returned open roles, and these
// are the 40 with the most. 40 is what one scan reads (SCAN_MAX_BOARDS). Template order is kept. Like the
// template, the list leans towards AI, developer tools and European tech.

/** How many careers pages one Discover scan reads. The server route enforces it and the starter list fits inside it. */
export const SCAN_MAX_BOARDS = 40;

export interface StarterCompany { name: string; url: string; ats: "greenhouse" | "ashby" | "lever" | "smartrecruiters" }

export const STARTER_COMPANIES: readonly StarterCompany[] = [
  { name: "Anthropic", url: "https://job-boards.greenhouse.io/anthropic", ats: "greenhouse" },
  { name: "Parloa", url: "https://jobs.ashbyhq.com/parloa", ats: "ashby" },
  { name: "Intercom", url: "https://job-boards.greenhouse.io/intercom", ats: "greenhouse" },
  { name: "Vercel", url: "https://job-boards.greenhouse.io/vercel", ats: "greenhouse" },
  { name: "Temporal", url: "https://jobs.ashbyhq.com/temporal", ats: "ashby" },
  { name: "Arize AI", url: "https://job-boards.greenhouse.io/arizeai", ats: "greenhouse" },
  { name: "RunPod", url: "https://jobs.ashbyhq.com/runpod", ats: "ashby" },
  { name: "Weights & Biases (CoreWeave)", url: "https://job-boards.greenhouse.io/coreweave", ats: "greenhouse" },
  { name: "Glean", url: "https://job-boards.greenhouse.io/gleanwork", ats: "greenhouse" },
  { name: "Dialpad", url: "https://job-boards.greenhouse.io/dialpad", ats: "greenhouse" },
  { name: "Gong", url: "https://job-boards.greenhouse.io/gongio", ats: "greenhouse" },
  { name: "Boomi", url: "https://job-boards.greenhouse.io/boomilp", ats: "greenhouse" },
  { name: "Cohere", url: "https://jobs.ashbyhq.com/cohere", ats: "ashby" },
  { name: "LangChain", url: "https://jobs.ashbyhq.com/langchain", ats: "ashby" },
  { name: "Mistral AI", url: "https://jobs.ashbyhq.com/mistral.ai", ats: "ashby" },
  { name: "Palantir", url: "https://jobs.lever.co/palantir", ats: "lever" },
  { name: "Later", url: "https://job-boards.greenhouse.io/later", ats: "greenhouse" },
  { name: "Hootsuite", url: "https://job-boards.greenhouse.io/hootsuite", ats: "greenhouse" },
  { name: "Black Forest Labs", url: "https://jobs.ashbyhq.com/black-forest-labs", ats: "ashby" },
  { name: "Helsing", url: "https://job-boards.greenhouse.io/helsing", ats: "greenhouse" },
  { name: "Celonis", url: "https://job-boards.greenhouse.io/celonis", ats: "greenhouse" },
  { name: "Contentful", url: "https://job-boards.greenhouse.io/contentful", ats: "greenhouse" },
  { name: "GetYourGuide", url: "https://jobs.ashbyhq.com/GetYourGuide", ats: "ashby" },
  { name: "HelloFresh", url: "https://job-boards.greenhouse.io/hellofresh", ats: "greenhouse" },
  { name: "N26", url: "https://job-boards.greenhouse.io/n26", ats: "greenhouse" },
  { name: "Trade Republic", url: "https://job-boards.greenhouse.io/traderepublicbank", ats: "greenhouse" },
  { name: "SumUp", url: "https://job-boards.greenhouse.io/sumup", ats: "greenhouse" },
  { name: "Qonto", url: "https://jobs.ashbyhq.com/qonto", ats: "ashby" },
  { name: "Forto", url: "https://jobs.ashbyhq.com/forto", ats: "ashby" },
  { name: "Pigment", url: "https://jobs.lever.co/pigment", ats: "lever" },
  { name: "Doctolib", url: "https://jobs.ashbyhq.com/doctolib", ats: "ashby" },
  { name: "Wayve", url: "https://jobs.ashbyhq.com/wayve", ats: "ashby" },
  { name: "Isomorphic Labs", url: "https://job-boards.greenhouse.io/isomorphiclabs", ats: "greenhouse" },
  { name: "PhysicsX", url: "https://job-boards.greenhouse.io/physicsx", ats: "greenhouse" },
  { name: "Spotify", url: "https://jobs.lever.co/spotify", ats: "lever" },
  { name: "Mollie", url: "https://jobs.ashbyhq.com/mollie", ats: "ashby" },
  { name: "Contentsquare (Hotjar)", url: "https://jobs.lever.co/contentsquare", ats: "lever" },
  { name: "Amplemarket", url: "https://job-boards.greenhouse.io/amplemarket", ats: "greenhouse" },
  { name: "Runway", url: "https://jobs.ashbyhq.com/runway-ml", ats: "ashby" },
  { name: "Freshworks", url: "https://careers.smartrecruiters.com/freshworks", ats: "smartrecruiters" },
];

/** The starter list as profile › Tracked companies stores it: one "Name — URL" line per company. */
export const STARTER_TRACKED_TEXT = STARTER_COMPANIES.map((c) => `${c.name} — ${c.url}`).join("\n");

/**
 * The member's tracked companies, or the starter list when they have never saved that section. A saved value,
 * even an empty one, is theirs: clearing the list keeps it cleared, as deleting a portals.yml entry does.
 * `reserve` keeps that many of a scan's SCAN_MAX_BOARDS slots free (the member's Watchlist URLs, scanned after the
 * tracked companies), so the starter list never pushes the member's own pages out of a scan.
 */
export function trackedCompaniesText(saved: string | undefined | null, { reserve = 0 }: { reserve?: number } = {}): { text: string; starter: boolean } {
  if (typeof saved === "string") return { text: saved, starter: false };
  const room = Math.max(0, SCAN_MAX_BOARDS - Math.max(0, reserve));
  return { text: room >= STARTER_COMPANIES.length ? STARTER_TRACKED_TEXT : STARTER_TRACKED_TEXT.split("\n").slice(0, room).join("\n"), starter: true };
}
