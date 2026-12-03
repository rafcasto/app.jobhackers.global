"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import AppShell from "@/components/AppShell";

// Signed in → the shell. Not → /login. One gate, no paywall, no onboarding wizard: the Compass is the first run.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  if (loading || !user) return <div className="min-h-screen grid place-items-center text-jh-mute animate-pulse">Loading…</div>;
  return <AppShell>{children}</AppShell>;
}
