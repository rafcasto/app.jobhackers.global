import { Suspense } from "react";
import CompassPage from "@/components/compass/CompassPage";

// CV — career-ops' cv.md, the one CV every tailored CV starts from.
export default function Page() {
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page="master-cv" /></Suspense>;
}
