import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { APPLY_MIN } from "./stages";
import type { Application } from "./types";

/** The application page's "Mark as Skip" note: the score against the apply line. */
export const skipNote = (score: number | null | undefined) => `Scored ${typeof score === "number" ? score.toFixed(1) : "—"} — under the ${APPLY_MIN.toFixed(1)} apply line`;

/** "Mark as Skip", as the application page writes it: a status event, then the row. */
export async function markSkip(uid: string, app: Pick<Application, "id" | "state">, today: string, note: string): Promise<void> {
  await createDoc(paths.statusEvents(uid), { applicationId: app.id, from: app.state, to: "skip", at: today, source: "web", note });
  await patchDoc(paths.application(uid, app.id), { state: "skip", stateAt: today });
}
