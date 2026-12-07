import { Suspense } from "react";
import CompassPage from "@/components/compass/CompassPage";

// LinkedIn — a JobHackers extra, no career-ops counterpart.
export default function Page() {
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page="linkedin" /></Suspense>;
}
