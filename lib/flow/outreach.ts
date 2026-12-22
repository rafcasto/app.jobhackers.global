// Tailor outreach's submenu (Application kit, step 1): three tools in the order you use them — know the company, find
// the person, write to them. `?tool=` picks one; anything else is the first. The sub-view opens in the page.

export const OUTREACH_TOOLS = [
  { key: "research", label: "Company research", body: "What they build, what moved lately, and your angle." },
  { key: "people", label: "People research", body: "The hiring manager, recruiter or peer to write to." },
  { key: "email", label: "Outreach", body: "An email from your own mailbox, or a LinkedIn note, to that person." },
] as const;
export type OutreachToolKey = (typeof OUTREACH_TOOLS)[number]["key"];

/** The URL param that names the open tool. */
export const OUTREACH_PARAM = "tool";
/** Outreach opened on one person (People research › Write to them): their contact id. */
export const OUTREACH_TO_PARAM = "to";

export function outreachTool(param: string | null | undefined): OutreachToolKey {
  return OUTREACH_TOOLS.find((t) => t.key === param)?.key ?? OUTREACH_TOOLS[0].key;
}

/** Tailor outreach, with one tool open, for one application. */
export const outreachHref = (id: string, tool: OutreachToolKey) => `/apply?id=${encodeURIComponent(id)}&step=outreach&${OUTREACH_PARAM}=${tool}`;
