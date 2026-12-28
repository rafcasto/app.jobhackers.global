"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminView from "@/components/access/AdminView";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";

// The admin portal: the members (two switches, one irreversible action), what the engine cost per member and per
// mode, and which model runs which mode. Everything through the Admin SDK routes (app/api/admin/*), so Firestore
// rules stay owner-only for everyone else.
export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !isAdmin) router.replace("/today"); }, [loading, isAdmin, router]);

  const call = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    if (!user) throw new Error("Sign in.");
    const token = await user.getIdToken();
    const res = await fetch(path, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, "content-type": "application/json" } });
    if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }, [user]);

  if (loading || !isAdmin) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Admin" intro="Who is in, what they use and what it costs." />
      <AdminView call={call} selfUid={user?.uid} />
    </div>
  );
}
