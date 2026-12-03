"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase/client";
import { writeSampleData } from "@/lib/pipeline/sample";

export default function SampleDataButton() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function load() {
    if (!user) return;
    setBusy(true); setError(null);
    try { await writeSampleData(db, user.uid); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't load the sample."); } finally { setBusy(false); }
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" onClick={load} disabled={busy} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? "Loading…" : "Load a sample search"}</button>
      {error && <span role="alert" className="text-xs text-jh-red">{error}</span>}
    </span>
  );
}
