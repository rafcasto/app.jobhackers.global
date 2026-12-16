// One place for where the member is. Targets › Location (stored as `location.city`, a key that never changes) is a list:
// every place they'd be based, one per line, home first. Narrative › Candidate location (`contact.location`) is where they
// live now, for a CV's header; left empty, it is the first Targets location — and a Targets list left empty falls back
// on it — so the member writes a place once. A single line saved before the list keeps working as a list of one.

type Wb = Record<string, Record<string, string> | undefined> | null | undefined;

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** Not a place: what a CV or a member writes for a work arrangement. */
const NOT_A_PLACE = /^(remote|hybrid|anywhere|on-?site|n\/?a)$/i;

/** Every place the member would be based, home first: Targets › Location, else the Candidate location. */
export function targetLocations(wb: Wb): string[] {
  const listed = lines(wb?.location?.city);
  if (listed.length) return listed;
  const own = (wb?.contact?.location ?? "").trim();
  return own ? [own] : [];
}

/** Where the member lives now — the CV header's location: Candidate location, else the first Targets location. */
export const candidateLocation = (wb: Wb): string => (wb?.contact?.location ?? "").trim() || lines(wb?.location?.city)[0] || "";

/** The home the evaluation measures a relocation from: the first Targets location, else the Candidate location. */
export const homeLocation = (wb: Wb): string | null => targetLocations(wb)[0] ?? null;

/** "Auckland, New Zealand" → "Auckland": the city alone, for a job that names only its city. */
export const cityOf = (place: string) => place.split(",")[0].trim();

/** A location read out of a CV (the ingest's seed, or cv.md's **Location:** line), or "" when it isn't a place. */
export function cvLocation(seed: { location?: string } | null | undefined, markdown = ""): string {
  const fromSeed = (seed?.location ?? "").trim();
  const fromHeader = markdown.match(/^\*\*Location:\*\*\s*(.+)$/im)?.[1]?.trim() ?? "";
  const pick = [fromSeed, fromHeader].find((v) => v && !NOT_A_PLACE.test(v)) ?? "";
  return pick.replace(/\s+/g, " ").slice(0, 120);
}

/** The empty location fields a CV's location fills: both blanks, never a value the member wrote. */
export function locationFillFromCv(wb: Wb, place: string): { contact?: { location: string }; location?: { city: string } } {
  if (!place) return {};
  return {
    ...(!(wb?.contact?.location ?? "").trim() ? { contact: { location: place } } : {}),
    ...(!lines(wb?.location?.city).length ? { location: { city: place } } : {}),
  };
}
