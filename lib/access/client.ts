"use client";

import { signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";

/** `isEditor`: may reword the app's text; every admin may. */
export interface Access { isAdmin: boolean; isEditor: boolean; isMember: boolean }
export const NO_ACCESS: Access = { isAdmin: false, isEditor: false, isMember: false };

/**
 * What this session may do. The token is refreshed first so a claim granted a moment ago shows. Without a `member`
 * claim the server decides (an account from before invitations is marked there), and only its clear "no" shuts the
 * door: on a network fault the app opens and the server still guards every call.
 */
export async function membershipOf(u: User): Promise<Access> {
  try {
    const { claims, token } = await u.getIdTokenResult(true);
    const isAdmin = claims.admin === true, isEditor = isAdmin || claims.editor === true;
    if (isAdmin || claims.member === true) return { isAdmin, isEditor, isMember: true };
    const res = await fetch("/api/access", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    if (res.status === 403) return NO_ACCESS;
    if (res.ok) await u.getIdToken(true);
  } catch { /* offline: see above */ }
  return { ...NO_ACCESS, isMember: true };
}

/** Leave no trace of someone who isn't a member: remove the account Google sign-in just made, or sign an older one out. */
export async function turnAway(u: User, isNew: boolean): Promise<void> {
  if (isNew) { try { await u.delete(); return; } catch { /* sign out instead */ } }
  await signOut(auth);
}

export const cleanAuthError = (e: unknown, fallback = "Something went wrong.") =>
  (e instanceof Error ? e.message : fallback).replace(/^Firebase:\s*/i, "").replace(/\s*\(auth\/[^)]+\)\.?$/, "").trim() || fallback;
