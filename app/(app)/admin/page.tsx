"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminView from "@/components/access/AdminView";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { useApi } from "@/lib/access/useApi";

// The admin portal: the members (three switches, one irreversible action), what the engine cost per member and per
// mode, and which model runs which mode. Everything through the Admin SDK routes (app/api/admin/*), so Firestore
// rules stay owner-only for everyone else.
export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !isAdmin) router.replace("/today"); }, [loading, isAdmin, router]);

  const call = useApi();

  if (loading || !isAdmin) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Admin" intro="Who is in, what they use and what it costs." />
      <AdminView call={call} selfUid={user?.uid} />
    </div>
  );
}
