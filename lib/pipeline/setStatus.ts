import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import type { ApplicationState } from "./stages";
import type { Application } from "./types";

/** One status change as the Pipeline's bulk action makes it: a status event, then the row (appliedAt set once). */
export async function setApplicationStatus(uid: string, app: Pick<Application, "id" | "state" | "appliedAt">, state: ApplicationState, today: string, note: string): Promise<void> {
  if (app.state === state) return;
  await createDoc(paths.statusEvents(uid), { applicationId: app.id, from: app.state, to: state, at: today, source: "web", note });
  await patchDoc(paths.application(uid, app.id), { state, stateAt: today, ...(state === "applied" && !app.appliedAt ? { appliedAt: today } : {}) });
}
