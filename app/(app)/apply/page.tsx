import { Suspense } from "react";
import ApplyView from "@/components/flow/ApplyView";
// Suspense: ApplyView reads ?id=, ?step= and ?run= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><ApplyView /></Suspense>; }
