"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

// "Export for career-ops": the Compass and Artefacts as career-ops' user layer, zipped —
// config/profile.yml · modes/_profile.md · modes/_brief.md · cv.md · article-digest.md ·
// interview-prep/story-bank.md · portals.yml · data/blacklist.md. Unzip into a career-ops data root.
export default function ExportButton() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (!user) return;
    setBusy(true); setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/careerops/export", { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "career-ops-user-layer.zip";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't export."); }
    finally { setBusy(false); }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={download} disabled={busy} className="btn-secondary btn-sm" title="config/profile.yml · modes/_profile.md · modes/_brief.md · cv.md · portals.yml · story-bank.md · blacklist.md">
        <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? "Exporting…" : "Export for career-ops"}
      </button>
      {error && <span role="alert" className="text-xs text-jh-red">{error}</span>}
    </span>
  );
}
