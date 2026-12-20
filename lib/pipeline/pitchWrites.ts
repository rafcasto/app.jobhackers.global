import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { PITCH_ADDED_NOTE, PITCH_SENT_NOTE, newPitchRow, pitchSent } from "./pitch";
import type { Application } from "./types";

/** Add a job › Pitch a role, and Career tools › Create-a-role pitch: the row lands in Triage (Inbox). */
export async function addPitch(uid: string, o: { company: string; role: string; today: string; email?: string }): Promise<string> {
  const ref = await createDoc(paths.applications(uid), { ...newPitchRow(o.company, o.role, o.today), ...(o.email ? { email: o.email } : {}) });
  await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: o.today, source: "web", note: PITCH_ADDED_NOTE });
  return ref.id;
}

/** "I sent the pitch" → Speculative. No `applied`, no `appliedAt`. Does nothing unless the row is an Evaluated pitch. */
export async function markPitchSent(uid: string, app: Pick<Application, "id" | "state" | "source">, today: string): Promise<boolean> {
  const change = pitchSent(app);
  if (!change) return false;
  await createDoc(paths.statusEvents(uid), { applicationId: app.id, from: change.from, to: change.to, at: today, source: "web", note: PITCH_SENT_NOTE });
  await patchDoc(paths.application(uid, app.id), { state: change.to, stateAt: today });
  return true;
}
