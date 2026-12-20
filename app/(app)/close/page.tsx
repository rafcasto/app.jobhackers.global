import { Suspense } from "react";
import CloseView from "@/components/flow/CloseView";
// Suspense: the flow page reads ?id= and ?step= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><CloseView /></Suspense>; }
