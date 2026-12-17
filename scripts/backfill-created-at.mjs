#!/usr/bin/env node
// Give every application and status event a `createdAt` it lacks. The browser lists both with orderBy("createdAt"),
// which leaves out any document without the field — rows the server created for "Evaluate fit" (app/api/evaluate)
// before this field was written there were on the tracker but never shown. The value used is the document's own
// `updatedAt`, else its create time. Reads the service account from .env.local like the app does.
//
//   node scripts/backfill-created-at.mjs           # dry run: lists what it would change
//   node scripts/backfill-created-at.mjs --apply   # writes
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const envPath = join(root, ".env.local");
if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 && existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const i = line.indexOf("=");
    if (i > 0 && !line.startsWith("#")) process.env[line.slice(0, i)] ??= line.slice(i + 1);
  }
}
const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
if (!b64) { console.error("Need FIREBASE_SERVICE_ACCOUNT_BASE64."); process.exit(1); }
const apply = process.argv.includes("--apply");

const db = getFirestore(initializeApp({ credential: cert(JSON.parse(Buffer.from(b64, "base64").toString("utf8"))) }));
let total = 0;
for (const name of ["applications", "statusEvents"]) {
  const snap = await db.collectionGroup(name).get();
  const missing = snap.docs.filter((d) => typeof d.get("createdAt") !== "number");
  console.log(`${name}: ${missing.length} of ${snap.size} without createdAt`);
  for (const d of missing) {
    const at = typeof d.get("updatedAt") === "number" ? d.get("updatedAt") : d.createTime.toMillis();
    const label = name === "applications" ? `${d.get("company") ?? "?"} — ${d.get("role") ?? "?"}` : `${d.get("from") ?? "∅"} → ${d.get("to") ?? "?"}`;
    console.log(`  ${d.ref.path}  ${label}  createdAt=${new Date(at).toISOString()}`);
    if (apply) await d.ref.update({ createdAt: at });
    total++;
  }
}
console.log(apply ? `Updated ${total} documents.` : `Dry run: ${total} documents would be updated. Re-run with --apply to write.`);
process.exit(0);
