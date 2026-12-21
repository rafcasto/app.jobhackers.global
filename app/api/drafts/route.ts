import { after } from "next/server";
import { anthropicConfigured } from "@/lib/anthropic/client";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isResponse } from "@/lib/server/auth";
import { executeDraft, startDraftRun } from "@/lib/server/draftRun";
import { draftStatus, isBackgroundDraft } from "@/lib/pipeline/draftRunState";
import type { Application } from "@/lib/pipeline/types";

export const runtime = "nodejs";
// The run happens after the response (after()), inside this same limit — lib/pipeline/draftRunState.ts draftStatus
// reads a run still "running" past it as cut off.
export const maxDuration = 300;

// Start a slow draft on the server and answer at once: the member may close the sheet. Body: the row, which draft
// (research · tailoredCv · coverLetter) and the member's message to the mode, built by the sheet. Answers { runId };
// the browser follows `users/{uid}/draftRuns/{runId}`, and the finished draft saves itself onto the row as a new version.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  if (!anthropicConfigured()) return new Response("The engine isn't configured yet (ANTHROPIC_API_KEY).", { status: 503 });
  const body = (await req.json().catch(() => null)) as { applicationId?: unknown; key?: unknown; message?: unknown } | null;
  const applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  const key = typeof body?.key === "string" ? body.key : "";
  const message = typeof body?.message === "string" ? body.message.slice(0, 400_000) : "";
  if (!applicationId || !isBackgroundDraft(key)) return new Response("Unknown draft.", { status: 400 });
  if (!message.trim()) return new Response("Nothing to work on.", { status: 400 });

  const snap = await adminDb().doc(`users/${user.uid}/applications/${applicationId}`).get();
  if (!snap.exists) return new Response("That row no longer exists.", { status: 404 });
  if (draftStatus((snap.data() as Application).draftRuns?.[key]) === "running") return new Response("This draft is already running. It updates when that run finishes.", { status: 409 });

  const runId = await startDraftRun(user.uid, applicationId, key);
  after(() => executeDraft(user.uid, user.email, runId, applicationId, key, message));
  return Response.json({ runId });
}
