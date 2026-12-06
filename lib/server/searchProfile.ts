// The search profile's Firestore side: where it lives, what it is read from. `/api/extension/me` and
// `/api/search/profile` both call `searchProfileFor` with the member's workbook; the reading itself is lib/search/expand.ts.

import { adminDb } from "../firebase/admin";
import { expandArchetypes, refreshSearchProfile, type ProfileInputs, type ProfileStore, type SearchProfile } from "../search/expand";
import { recordUsage } from "./usage";

type Workbook = Record<string, Record<string, string> | undefined>;

export const searchProfilePath = (uid: string) => `users/${uid}/extension/searchProfile`;

/** The inputs the reading depends on, from the workbook: the archetypes text and the title, seniority and industry around it. */
export function profileInputs(w: Workbook): ProfileInputs {
  return { archetypes: w.roles?.archetypes ?? "", role: w.roles?.role ?? "", seniority: w.seniority?.seniority ?? "", industry: w.industry?.industry ?? "" };
}

export function profileStore(uid: string): ProfileStore {
  const ref = adminDb().doc(searchProfilePath(uid));
  return {
    read: async () => ((await ref.get()).data() as SearchProfile | undefined) ?? null,
    write: async (p) => { await ref.set(p); },
  };
}

/** The member's profile, fresh for their workbook — cached when nothing changed. */
export const searchProfileFor = (uid: string, workbook: Workbook, email: string | null = null): Promise<SearchProfile> =>
  refreshSearchProfile(profileInputs(workbook), profileStore(uid), {
    expand: (inputs) => expandArchetypes(inputs, (usage, model, stopReason) => { void recordUsage({ uid, email, mode: "search-profile", model, usage, stopReason }); }),
  });
