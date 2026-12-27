"use client";

import { signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";

/**
 * What this session may do. The token is refreshed first so a claim granted a moment ago shows. Without a `member`
 * claim the server decides (an account from before invitations is marked there), and only its clear "no" shuts the
 * door: on a network fault the app opens and the server still guards every call.
 */
export async function membershipOf(u: User): Promise<{ isAdmin: boolean; isMember: boolean }> {
  try {
    const { claims, token } = await u.getIdTokenResult(true);
    const isAdmin = claims.admin === true;
    if (isAdmin || claims.member === true) return { isAdmin, isMember: true };
    const res = await fetch("/api/access", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    if (res.status === 403) return { isAdmin: false, isMember: false };
    if (res.ok) await u.getIdToken(true);
  } catch { /* offline: see above */ }
  return { isAdmin: false, isMember: true };
}

/** Leave no trace of someone who isn't a member: remove the account Google sign-in just made, or sign an older one out. */
export async function turnAway(u: User, isNew: boolean): Promise<void> {
  if (isNew) { try { await u.delete(); return; } catch { /* sign out instead */ } }
  await signOut(auth);
}

export const cleanAuthError = (e: unknown, fallback = "Something went wrong.") =>
  (e instanceof Error ? e.message : fallback).replace(/^Firebase:\s*/i, "").replace(/\s*\(auth\/[^)]+\)\.?$/, "").trim() || fallback;
