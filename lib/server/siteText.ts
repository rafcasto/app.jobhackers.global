import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { adminAuth, adminDb } from "../firebase/admin";
import { ALL_TEXT, applyEdit, publishedOf, type TextAction, type TextEntries } from "../text/registry";
import type { TextMap } from "../text/types";

// Reworded text: `config/siteText` holds every entry ({ live, draft }), `textHistory/{key}/versions` what was published,
// when and by whom. Server-only (firestore.rules refuses both to browsers): members get the published wording with the page.

const TAG = "site-text";
const doc = () => adminDb().doc("config/siteText");
export const versions = (key: string) => adminDb().collection(`textHistory/${key}/versions`);

export async function readEntries(): Promise<TextEntries> {
  return ((await doc().get()).data()?.entries ?? {}) as TextEntries;
}

const cached = unstable_cache(async () => publishedOf(await readEntries()), [TAG], { tags: [TAG], revalidate: 300 });

/** Published wording for the root layout. Never throws and never keeps a page waiting: without it, the originals show. */
export async function publishedText(): Promise<TextMap> {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) return {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("timed out")), 3000); });
  try { return await Promise.race([cached(), late]); }
  catch (e) { console.error(JSON.stringify({ at: "text.read", error: e instanceof Error ? e.message : String(e) })); return {}; }
  finally { clearTimeout(timer); }
}

/** Save one change. False when someone else changed this text since `seen` (the `at` the editor last loaded). */
export async function saveEdit(key: string, action: TextAction, text: string | null, seen: number, uid: string): Promise<boolean> {
  const def = ALL_TEXT[key], now = Date.now();
  const saved = await adminDb().runTransaction(async (tx) => {
    const entries = { ...(((await tx.get(doc())).data()?.entries ?? {}) as TextEntries) }, before = entries[key];
    if ((before?.at ?? 0) !== seen) return false;
    const next = applyEdit(def, before, action, text, now);
    if (next) entries[key] = next; else delete entries[key];
    tx.set(doc(), { entries });
    if (action === "publish" && before?.live !== next?.live) tx.create(versions(key).doc(), { at: now, uid, from: before?.live ?? null, to: next?.live ?? null });
    return true;
  });
  // The next page load reads the new wording instead of the cached one.
  if (saved && action === "publish") revalidateTag(TAG, { expire: 0 });
  return saved;
}

/** `from` and `to`: a text, an email template, or null for the original wording. */
export interface Version<T = unknown> { at: number; by: string; from: T | null; to: T | null }

/** The latest changes, newest first. Only the account id is stored, so a removed member leaves no name or email behind. */
export async function readHistory(key: string): Promise<Version[]> {
  const rows = (await versions(key).orderBy("at", "desc").limit(20).get()).docs.map((d) => d.data() as { at: number; uid: string; from: unknown; to: unknown });
  const uids = [...new Set(rows.map((r) => r.uid))];
  const who = new Map(uids.length ? (await adminAuth().getUsers(uids.map((uid) => ({ uid })))).users.map((u) => [u.uid, u.email ?? "An editor"]) : []);
  return rows.map(({ uid, at, from, to }) => ({ at, from, to, by: who.get(uid) ?? "A former editor" }));
}
