"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import AppShell from "@/components/AppShell";

// A signed-in member → the shell. Anyone else → /login. One gate, no paywall, no onboarding wizard: the profile is the first run.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, isMember } = useAuth();
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (loading || (user && isMember)) return;
    // The extension's connect page carries a one-time code, and a shared link its URL; keep them through the sign-in. Everything else lands on Today.
    const here = window.location.pathname + window.location.search;
    router.replace(here.startsWith("/extension/") || here.startsWith("/capture") ? `/login?next=${encodeURIComponent(here)}` : "/login");
  }, [loading, user, isMember, router]);
  // If Firebase hasn't answered in six seconds (offline, blocked, misconfigured), say so and offer the door.
  useEffect(() => { const t = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(t); }, []);

  if (loading || !user || !isMember) {
    return (
      <div className="min-h-screen grid place-items-center bg-jh-paper px-4" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-4 text-center">
          <Image src="/logo-hand.png" alt="" width={40} height={40} aria-hidden priority />
          <p className="font-display font-semibold text-jh-ink animate-pulse">Opening JobHackers…</p>
          {slow && (
            <p className="max-w-xs text-sm text-jh-mute">
              This is taking longer than usual. <Link href="/login" className="link">Sign in</Link>, or check that the Firebase variables are set where this site runs.
            </p>
          )}
        </div>
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}
