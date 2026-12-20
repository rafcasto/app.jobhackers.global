import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import type { Application } from "./types";

export { evaluateSkipNote, kitSkipNote, skipNote } from "./skipNote";

/** "Mark as Skip", as the application page writes it: a status event, then the row. */
export async function markSkip(uid: string, app: Pick<Application, "id" | "state">, today: string, note: string): Promise<void> {
  await createDoc(paths.statusEvents(uid), { applicationId: app.id, from: app.state, to: "skip", at: today, source: "web", note });
  await patchDoc(paths.application(uid, app.id), { state: "skip", stateAt: today });
}
