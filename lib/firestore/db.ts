"use client";

import {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, writeBatch, runTransaction,
  type CollectionReference, type DocumentReference, type DocumentData,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";

// Every path the portal reads or writes, in one place. All of it lives under the member.
export const paths = {
  profile: (uid: string) => doc(db, "users", uid),
  /** profile + CV + story bank sections: { [sectionKey]: { [field]: string } } */
  workbook: (uid: string) => doc(db, "users", uid, "workbook", "sections"),
  cadence: (uid: string) => doc(db, "users", uid, "settings", "cadence"),
  /** Linked mailboxes (Gmail, Outlook): addresses and sync status only — the tokens never leave the server (lib/mail/types.ts). */
  mailbox: (uid: string) => doc(db, "users", uid, "settings", "mailbox"),
  /** People at pipeline companies who wrote in and aren't contacts yet — written by the mail sync (lib/server/mail/store.ts). */
  mailSuggestions: (uid: string) => collection(db, "users", uid, "mailSuggestions"),
  mailSuggestion: (uid: string, id: string) => doc(db, "users", uid, "mailSuggestions", id),
  /** The Preparation page's ticks and "My prep tasks" (career-ops' data/prep-progress.json) — never written into the drafts themselves. */
  /** The CV as it was before the last upload replaced it (career-ops: "Save updates cv.md and backs up the previous version"). */
  cvBackup: (uid: string) => doc(db, "users", uid, "settings", "cvBackup"),
  prepProgress: (uid: string) => doc(db, "users", uid, "settings", "prepProgress"),
  /** Today rows marked Done today (lib/today/done.ts): { day, keys }. */
  todayDone: (uid: string) => doc(db, "users", uid, "settings", "todayDone"),
  applications: (uid: string) => collection(db, "users", uid, "applications"),
  application: (uid: string, id: string) => doc(db, "users", uid, "applications", id),
  statusEvents: (uid: string) => collection(db, "users", uid, "statusEvents"),
  /** Server evaluations (lib/server/evaluate.ts): status, the report as it streams, a gate's question. */
  evaluationRun: (uid: string, id: string) => doc(db, "users", uid, "evaluationRuns", id),
  /** Server drafts (lib/server/draftRun.ts): the draft as it streams. */
  draftRun: (uid: string, id: string) => doc(db, "users", uid, "draftRuns", id),
  contacts: (uid: string) => collection(db, "users", uid, "contacts"),
  contact: (uid: string, id: string) => doc(db, "users", uid, "contacts", id),
  touches: (uid: string) => collection(db, "users", uid, "touches"),
  touch: (uid: string, id: string) => doc(db, "users", uid, "touches", id),
  /** Discover: postings the member dismissed, by URL, so a scan never shows them again (career-ops' scan-history). */
  discoverSeen: (uid: string) => doc(db, "users", uid, "discover", "seen"),
  /** Discover: the latest scan's result, whichever engine read the boards — so the page reopens on it (lib/extension/discoverMap.ts → StoredScan). */
  discoverLast: (uid: string) => doc(db, "users", uid, "discover", "lastScan"),
  /** Discover: each new role a scan found, its triage and where it went — inbox (≥ 3.5), to decide, dismissed (lib/discover/candidates.ts). Also the scan history. */
  discoverCandidates: (uid: string) => collection(db, "users", uid, "discoverCandidates"),
  discoverCandidate: (uid: string, id: string) => doc(db, "users", uid, "discoverCandidates", id),
  /** Intake ledger: which documents were brought in, by hash, so a re-run proposes only new material. */
  intake: (uid: string) => doc(db, "users", uid, "intake", "state"),
  /** The browser extension's connection: when, which browser — written by /api/extension/token. */
  extensionConnection: (uid: string) => doc(db, "users", uid, "extension", "connection"),
  /** The member's archetypes as the AI read them (lib/search/expand.ts) — written by the server, shown under the profile box and used by every scan. */
  searchProfile: (uid: string) => doc(db, "users", uid, "extension", "searchProfile"),
  /** The answer library: what the member put on earlier application forms, one document per question (lib/apply/library.ts). Written by the server at each fill. */
  answerLibrary: (uid: string) => collection(db, "users", uid, "answerLibrary"),
  answerLibraryEntry: (uid: string, id: string) => doc(db, "users", uid, "answerLibrary", id),
};

export function useLiveCollection<T extends { id: string }>(uid: string | undefined, pathFn: (uid: string) => CollectionReference, orderField = "createdAt") {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid) return;
    const q = query(pathFn(uid), orderBy(orderField, "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) })) as T[]);
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [uid, pathFn, orderField]);
  return { data, loading };
}

export function useLiveDoc<T>(ref: DocumentReference | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const key = ref?.path;
  useEffect(() => {
    if (!ref) return;
    const unsub = onSnapshot(ref, (snap) => { setData(snap.exists() ? (snap.data() as T) : null); setLoading(false); }, () => setLoading(false));
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data, loading };
}

export const createDoc = (col: CollectionReference, data: Record<string, unknown>) => addDoc(col, { ...data, createdAt: Date.now() });
/** The whole document, replaced — for state written as one object (removed keys must go). */
export const replaceDoc = (ref: DocumentReference, data: Record<string, unknown>) => setDoc(ref, data);
export const mergeDoc = (ref: DocumentReference, data: Record<string, unknown>) => setDoc(ref, data, { merge: true });
export const patchDoc = (ref: DocumentReference, data: Record<string, unknown>) => updateDoc(ref, { ...data, updatedAt: Date.now() });
/** A patch worked out from the document as it is now, in one transaction — for rewriting a list another tab may have added to. */
export const patchFromCurrent = <T,>(ref: DocumentReference, change: (current: T) => Record<string, unknown>) => runTransaction(db, async (tx) => {
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error("This was deleted.");
  tx.update(ref, { ...change({ id: snap.id, ...snap.data() } as T), updatedAt: Date.now() });
});
/** The member opened a result: `field` (a run's `viewedAt`) takes the time. Bookkeeping — `updatedAt` is left alone, so the row doesn't read as edited. */
export const markViewed = (ref: DocumentReference, field: string) => updateDoc(ref, { [field]: Date.now() });
export const removeDoc = (ref: DocumentReference) => deleteDoc(ref);
export { serverTimestamp, writeBatch, doc, collection };
