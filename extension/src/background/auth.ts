// The member's session, held by the background alone. Firebase Auth's web-extension build persists it in the
// extension's own IndexedDB and refreshes it itself; the custom token from the connect page is spent once, here.

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, signInWithCustomToken, signOut as fbSignOut, onAuthStateChanged, type User } from "firebase/auth/web-extension";

const app = getApps().length ? getApp() : initializeApp(__FIREBASE_CONFIG__);
export const auth = getAuth(app);

/** Resolves once Firebase has restored (or found no) session — before this, `auth.currentUser` is a lie. */
const ready = new Promise<User | null>((resolve) => { const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); }); });

export async function currentUser(): Promise<User | null> { await ready; return auth.currentUser; }
export async function idToken(): Promise<string | null> { const u = await currentUser(); return u ? u.getIdToken() : null; }
export async function signInWithConnectToken(customToken: string): Promise<User> { return (await signInWithCustomToken(auth, customToken)).user; }
export async function signOut(): Promise<void> { await fbSignOut(auth); }
