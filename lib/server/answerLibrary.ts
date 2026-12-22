// The answer library's store: users/{uid}/answerLibrary/{sha of the question}. One document per question, so the same
// question on a second form updates its answer instead of adding another.

import { createHash } from "node:crypto";
import { adminDb } from "../firebase/admin";
import { collectEntries, keepsExisting, type LibraryEntry } from "../apply/library";
import type { ApplyField } from "../apply/form";

const LIBRARY_READ_MAX = 500;
const col = (uid: string) => adminDb().collection(`users/${uid}/answerLibrary`);
export const libraryId = (key: string) => createHash("sha256").update(key).digest("hex").slice(0, 32);

export async function loadLibrary(uid: string): Promise<LibraryEntry[]> {
  const snap = await col(uid).orderBy("updatedAt", "desc").limit(LIBRARY_READ_MAX).get();
  return snap.docs.map((d) => d.data() as LibraryEntry).filter((e) => typeof e.key === "string" && typeof e.value === "string");
}

/** A filled form's answers into the library. Returns how many were written. Never throws: the fill does not wait on it. */
export async function rememberAnswers(input: { uid: string; fields: ApplyField[]; answers: Record<string, string>; edited: string[]; existing: readonly LibraryEntry[]; applicationId?: string }): Promise<number> {
  try {
    const found = collectEntries(input);
    if (!found.length) return 0;
    const db = adminDb();
    const row = input.applicationId ? (await db.doc(`users/${input.uid}/applications/${input.applicationId}`).get()).data() : undefined;
    const from = { ...(input.applicationId && row ? { applicationId: input.applicationId } : {}), ...(typeof row?.company === "string" && row.company ? { company: row.company } : {}), ...(typeof row?.role === "string" && row.role ? { role: row.role } : {}) };
    const had = new Map(input.existing.map((e) => [e.key, e]));
    const now = Date.now();
    const batch = db.batch();
    for (const e of found) {
      const old = had.get(e.key);
      const ref = col(input.uid).doc(libraryId(e.key));
      // The member's own words stay; the form still counts as a use.
      if (keepsExisting(old, e)) batch.set(ref, { uses: (old?.uses ?? 1) + 1, updatedAt: now }, { merge: true });
      else batch.set(ref, { ...e, ...from, uses: (old?.uses ?? 0) + 1, createdAt: old?.createdAt ?? now, updatedAt: now }, { merge: true });
    }
    await batch.commit();
    return found.length;
  } catch (e) { console.error("[apply.library] save failed", e); return 0; }
}
