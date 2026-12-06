import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { adminDb } from "../firebase/admin";
import { costUsd, type UsageCounts } from "../anthropic/models";

// The usage ledger: one document per model call, under the top-level `usage` collection (server-only — the Firestore
// rules deny every client, the Admin SDK writes it). The admin page sums it per member, per mode and per day.

export interface UsageRecord extends UsageCounts {
  uid: string;
  email: string | null;
  mode: string;
  model: string;
  costUsd: number;
  /** ms since the epoch, and the UTC calendar day — the ledger groups by day without a time zone argument. */
  at: number;
  day: string;
  durationMs: number | null;
  stopReason: string | null;
}

/** The counts the ledger keeps, from the API's usage block. A missing field is zero, never NaN. */
export function countsFromUsage(u: Anthropic.Usage | null | undefined): UsageCounts {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    inputTokens: n(u?.input_tokens), outputTokens: n(u?.output_tokens),
    cacheWriteTokens: n(u?.cache_creation_input_tokens), cacheReadTokens: n(u?.cache_read_input_tokens),
    webSearches: n(u?.server_tool_use?.web_search_requests),
  };
}

export async function recordUsage(r: { uid: string; email: string | null; mode: string; model: string; usage: Anthropic.Usage | null | undefined; startedAt?: number; stopReason?: string | null }): Promise<UsageRecord | null> {
  try {
    const counts = countsFromUsage(r.usage);
    const at = Date.now();
    const rec: UsageRecord = {
      ...counts, uid: r.uid, email: r.email, mode: r.mode, model: r.model, costUsd: costUsd(r.model, counts),
      at, day: new Date(at).toISOString().slice(0, 10), durationMs: r.startedAt ? at - r.startedAt : null, stopReason: r.stopReason ?? null,
    };
    await adminDb().collection("usage").add(rec);
    console.info(JSON.stringify({ at: "usage", uid: r.uid, mode: r.mode, model: r.model, in: counts.inputTokens, out: counts.outputTokens, cacheRead: counts.cacheReadTokens, search: counts.webSearches, usd: rec.costUsd }));
    return rec;
  } catch (e) {
    // The ledger is bookkeeping; a failed write never fails the member's call.
    console.warn(JSON.stringify({ at: "usage.failed", uid: r.uid, mode: r.mode, error: e instanceof Error ? e.message : String(e) }));
    return null;
  }
}
