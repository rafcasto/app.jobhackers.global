import { Suspense } from "react";
import CaptureView from "@/components/capture/CaptureView";
// Suspense: CaptureView reads the share target's ?url= ?text= ?title= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><CaptureView /></Suspense>; }
