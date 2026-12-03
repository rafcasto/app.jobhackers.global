"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import AppShell from "@/components/AppShell";

// Signed in → the shell. Not → /login. One gate, no paywall, no onboarding wizard: the Compass is the first run.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  // If Firebase hasn't answered in six seconds (offline, blocked, misconfigured), say so and offer the door.
  useEffect(() => { const t = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(t); }, []);

  if (loading || !user) {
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
