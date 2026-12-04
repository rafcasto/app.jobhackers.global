import { Suspense } from "react";
import TrackerView from "@/components/pipeline/TrackerView";
// Suspense: TrackerView reads ?open= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><TrackerView /></Suspense>; }
