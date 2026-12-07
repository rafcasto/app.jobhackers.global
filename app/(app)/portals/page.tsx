import { Suspense } from "react";
import CompassPage from "@/components/compass/CompassPage";

// Portals — career-ops' portals.yml: tracked companies, job boards, scan filters.
export default function Page() {
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page="companies" /></Suspense>;
}
