import { Suspense } from "react";
import CompassPage from "@/components/compass/CompassPage";

// Story bank — career-ops' interview-prep/story-bank.md (STAR+R).
export default function Page() {
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page="story-bank" /></Suspense>;
}
