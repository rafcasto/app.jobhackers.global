import { ALL_TEXT } from "./registry";
import { SECTIONS, type PageKey } from "@/lib/compass/sections";
import type { Say } from "./types";

// The editor's map: every editable text, placed on the page where a member reads it, in the order members meet the pages.
// Only the editor reads this. It moves nothing in the app: the menu members see is lib/nav.ts.

/** A name on the map: a text members read (so a published rename shows here too), or words of its own. */
type Named = { menu: string; name?: undefined } | { name: string; menu?: undefined };
/** One page. `has`: the start of every key on it, in the order they are listed. `kid`: drawn under the page before it. */
export type Stop = Named & { id: string; has: readonly string[]; kid?: boolean };
/** Pages that share one sidebar row; `menu` names it. */
export interface MapRow { menu?: string; stops: readonly Stop[] }
export interface MapGroup { menu?: string; name?: string; rows: readonly MapRow[] }

/** A True North or Artefacts page: its heading, then its sections. */
const page = (key: PageKey) => [`pages.${key}.`, ...SECTIONS.filter((s) => s.page === key).map((s) => `sections.${s.key}.`)];

export const JOURNEY: readonly MapGroup[] = [
  { name: "Before sign-in", rows: [{ stops: [
    { id: "home", name: "Home page", has: ["landing."] },
    { id: "invite", name: "Invitation", has: ["invite."] },
    { id: "login", name: "Sign in", has: ["login."] },
    { id: "password", name: "New password", has: ["password."] },
  ] }] },
  { rows: [{ stops: [{ id: "today", menu: "menu.row.today", has: ["today.", "adding.start.", "tools.first."] }] }] },
  { menu: "menu.group.find-apply", rows: [
    { menu: "menu.row.find", stops: [
      { id: "add", menu: "menu.add-job", has: ["role.workspace."] },
      { id: "triage", menu: "menu.tab.triage", has: ["jobs.triage.", "adding.inbox.", "adding.hunt.", "adding.linkedin."] },
      { id: "posting", name: "Evaluate a posting", kid: true, has: ["adding.evaluate.", "adding.upload."] },
      { id: "evaluate", menu: "menu.tab.evaluate", has: ["jobs.evaluate."] },
      { id: "compare", name: "Compare roles", kid: true, has: ["role.compare."] },
    ] },
    { menu: "menu.row.apply", stops: [
      { id: "kit", menu: "menu.tab.kit", has: ["steps.apply.title", "apply."] },
      { id: "outreach", menu: "steps.apply.outreach.label", kid: true, has: ["steps.apply.outreach.", "steps.tool.research.", "steps.tool.people.", "steps.tool.email.", "apply.outreach.", "kit.research.", "tools.people.", "kit.email."] },
      { id: "cv-step", menu: "steps.apply.cv.label", kid: true, has: ["steps.apply.cv.", "steps.tool.tailored.", "steps.tool.pdf.", "steps.tool.studio.", "kit.tailor.", "kit.pdf.", "tools.studio."] },
      { id: "cover", menu: "steps.apply.cover.label", kid: true, has: ["steps.apply.cover.", "kit.cover."] },
      { id: "submit", menu: "steps.apply.submit.label", kid: true, has: ["steps.apply.submit.", "apply.fill.", "kit.answers.", "records.checklist.", "records.answers."] },
      { id: "drafts", name: "In every draft", kid: true, has: ["steps.status.", "kit.draft.", "kit.facts.", "kit.markers."] },
      { id: "followups", menu: "menu.tab.followups", has: ["followups.", "mail.", "tools.composer.", "tools.reply.", "adding.invite.", "role.intros."] },
    ] },
  ] },
  { menu: "menu.group.meet-convince", rows: [{ stops: [
    { id: "interview", menu: "menu.row.interview", has: ["steps.interview.title", "interview."] },
    { id: "prep", menu: "steps.interview.prep.label", kid: true, has: ["steps.interview.prep.", "steps.tool.prep.", "steps.tool.plan.", "steps.tool.practice.", "steps.tool.assessments.", "kit.prep.", "kit.plan.", "kit.practice.", "records.assessments."] },
    { id: "star", menu: "steps.interview.star.label", kid: true, has: ["steps.interview.star.", "interview.stories.", ...page("story-bank")] },
    { id: "debrief", menu: "steps.interview.debrief.label", kid: true, has: ["steps.interview.debrief.", "kit.debrief."] },
    { id: "flags", menu: "steps.interview.flags.label", kid: true, has: ["steps.interview.flags.", "kit.flags."] },
    { id: "close", menu: "menu.row.close", has: ["steps.close.title", "close."] },
    { id: "negotiate", menu: "steps.close.negotiate.label", kid: true, has: ["steps.close.negotiate.", "kit.salary."] },
    { id: "contract", menu: "steps.close.contract.label", kid: true, has: ["steps.close.contract.", "kit.offer."] },
    { id: "gonogo", menu: "steps.close.gonogo.label", kid: true, has: ["steps.close.gonogo.", "board.outcome."] },
  ] }] },
  { menu: "menu.group.funnel", rows: [{ stops: [
    { id: "board", menu: "menu.row.board", has: ["board.", "adding.manual."] },
    { id: "role", name: "Role page", kid: true, has: ["role.", "adding.pitch.", "board.report.", "board.people.", "board.contact.", "board.outcome.", "board.sponsor.", "board.confirm.", "records.assessments.", "tools.run.", "tools.latex."] },
    { id: "analytics", menu: "menu.row.analytics", has: ["analytics."] },
  ] }] },
  { menu: "menu.group.you", rows: [
    { menu: "menu.row.profile", stops: [
      { id: "narrative", menu: "menu.tab.narrative", has: page("narrative") },
      { id: "targets", menu: "menu.tab.true-north", has: [...page("true-north"), "north.roles."] },
      { id: "companies", menu: "menu.tab.companies", has: [...page("companies"), "sections.schedule.", "north.companies.", "records.scans."] },
      { id: "north", name: "On all three pages", kid: true, has: ["north."] },
      { id: "intake", menu: "menu.tab.intake", has: ["artefacts.import.", "artefacts.files."] },
    ] },
    { menu: "menu.row.artefacts", stops: [
      { id: "cv", menu: "menu.tab.master-cv", has: [...page("master-cv"), "artefacts.cv.", "artefacts.upload."] },
      { id: "digest", menu: "menu.tab.article-digest", has: page("article-digest") },
      { id: "import", menu: "menu.tab.artefacts-import", has: ["artefacts.import.", "artefacts.files."] },
    ] },
  ] },
  { name: "Anywhere", rows: [{ stops: [
    { id: "menu", name: "Menu", has: ["menu."] },
    { id: "settings", menu: "menu.settings", has: ["settings."] },
    { id: "off", name: "Pages off the menu", has: [...page("linkedin"), "records.documents.", "records.preparation.", "adding.capture.", "tools.list.", "tools.talk."] },
  ] }] },
];

interface Placed { stop: Stop; row: MapRow; group: MapGroup }
const PLACES: readonly Placed[] = JOURNEY.flatMap((group) => group.rows.flatMap((row) => row.stops.map((stop) => ({ stop, row, group }))));

/** Every page a text shows on. The longest matching start wins; pages that name the same one share the text. */
const found = new Map<string, Placed[]>();
const listed = new Map<string, { key: string; at: number }[]>();
for (const key of Object.keys(ALL_TEXT)) {
  const fits = PLACES.flatMap((p) => p.stop.has.flatMap((h, at) => (key.startsWith(h) ? [{ p, at, size: h.length }] : [])));
  const best = fits.filter((f) => f.size === Math.max(...fits.map((x) => x.size)));
  found.set(key, best.map((f) => f.p));
  for (const { p, at } of best) listed.set(p.stop.id, [...(listed.get(p.stop.id) ?? []), { key, at }]);
}
const KEYS = new Map([...listed].map(([id, rows]) => [id, rows.sort((a, b) => a.at - b.at).map((r) => r.key)]));

export const STOPS: readonly Stop[] = PLACES.map((p) => p.stop);
/** The texts on one page, in the order its `has` lists them. */
export const keysAt = (id: string): readonly string[] => KEYS.get(id) ?? [];
export const stopsOf = (key: string): readonly Stop[] => (found.get(key) ?? []).map((p) => p.stop);

/** A page, row or group's name as members read it today; "" when it has none. */
export const mapName = (x: { menu?: string; name?: string }, say: Say): string => (x.menu ? say(x.menu, ALL_TEXT[x.menu].original) : x.name ?? "");

/** The way to a page: "Find & Apply › Apply › Application kit › Tailor CV". */
export function pathTo(id: string, say: Say): string {
  const at = PLACES.find((p) => p.stop.id === id);
  if (!at) return "";
  const { stops } = at.row, parent = at.stop.kid ? stops.slice(0, stops.indexOf(at.stop)).findLast((s) => !s.kid) : undefined;
  return [at.group, at.row, parent, at.stop].map((x) => (x ? mapName(x, say) : "")).filter((n, i, all) => n && n !== all[i - 1]).join(" › ");
}
