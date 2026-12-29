"use client";

import { useCallback } from "react";
import { useAuth } from "@/components/AuthProvider";

export type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;

/** Call one of our JSON routes as the signed-in user. A refusal throws the server's own sentence. */
export function useApi(): Call {
  const { user } = useAuth();
  return useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    if (!user) throw new Error("Sign in.");
    const token = await user.getIdToken();
    const res = await fetch(path, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, "content-type": "application/json" } });
    if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }, [user]);
}
