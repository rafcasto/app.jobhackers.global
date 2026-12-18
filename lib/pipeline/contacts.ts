import type { Contact } from "./types";

// Contact ↔ application is many-to-many: a recruiter can handle more than one role. `applicationIds` is the list;
// `applicationId` stays as the first one for older readers (the cadence's thread view). A contact saved before the
// list existed has only `applicationId` — it reads as a list of one, and the first link or unlink writes both. Pure.

type Linkable = Pick<Contact, "applicationId" | "applicationIds">;

/** Every application the contact is on, old shape or new. */
export function contactAppIds(c: Linkable): string[] {
  return [...new Set([...(c.applicationIds ?? []), ...(c.applicationId ? [c.applicationId] : [])].filter(Boolean))];
}

export const onApplication = (c: Linkable, applicationId: string) => contactAppIds(c).includes(applicationId);

/** The fields to write when linking the contact to one more application. */
export function linkPatch(c: Linkable, applicationId: string): { applicationIds: string[]; applicationId: string } {
  const ids = [...new Set([...contactAppIds(c), applicationId])];
  return { applicationIds: ids, applicationId: c.applicationId && ids.includes(c.applicationId) ? c.applicationId : ids[0] };
}

/** The fields to write when taking the contact off an application. */
export function unlinkPatch(c: Linkable, applicationId: string): { applicationIds: string[]; applicationId: string | null } {
  const ids = contactAppIds(c).filter((id) => id !== applicationId);
  return { applicationIds: ids, applicationId: c.applicationId && ids.includes(c.applicationId) ? c.applicationId : ids[0] ?? null };
}
