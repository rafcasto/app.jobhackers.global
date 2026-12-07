import { Suspense } from "react";
import CompareView from "@/components/pipeline/CompareView";
// Suspense: CompareView reads ?ids= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><CompareView /></Suspense>; }
