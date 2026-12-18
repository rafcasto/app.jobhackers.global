import { Suspense } from "react";
import CompassPage from "@/components/compass/CompassPage";

// Article digest — career-ops' article-digest.md (Artefacts). Stored as workbook.digest, as before.
export default function Page() {
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page="article-digest" /></Suspense>;
}
