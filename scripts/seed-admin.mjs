#!/usr/bin/env node
// Create (or update) an admin member: a Firebase Auth user with the `admin` custom claim and a
// profile document. Reads the service account from .env.local like the app does.
//
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' node scripts/seed-admin.mjs
//
// The password is read from the environment only — never pass it on the command line of a shared
// machine, never commit it. Re-running updates the password and keeps the claim.
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const envPath = join(root, ".env.local");
if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 && existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const i = line.indexOf("=");
    if (i > 0 && !line.startsWith("#")) process.env[line.slice(0, i)] ??= line.slice(i + 1);
  }
}
const email = process.env.ADMIN_EMAIL, password = process.env.ADMIN_PASSWORD, b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
if (!email || !password || !b64) { console.error("Need ADMIN_EMAIL, ADMIN_PASSWORD and FIREBASE_SERVICE_ACCOUNT_BASE64."); process.exit(1); }

const app = initializeApp({ credential: cert(JSON.parse(Buffer.from(b64, "base64").toString("utf8"))) });
const auth = getAuth(app), db = getFirestore(app);
let user;
try { user = await auth.getUserByEmail(email); await auth.updateUser(user.uid, { password, emailVerified: true, disabled: false }); console.log(`updated ${email}`); }
catch (e) { if (e.code !== "auth/user-not-found") throw e; user = await auth.createUser({ email, password, emailVerified: true }); console.log(`created ${email}`); }
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), admin: true });
await db.doc(`users/${user.uid}`).set({ email, createdAt: Date.now(), admin: true }, { merge: true });
console.log(`admin claim set on ${user.uid}. Sign out and back in for the claim to take effect.`);
process.exit(0);
