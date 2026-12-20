import { Suspense } from "react";
import InterviewView from "@/components/flow/InterviewView";
// Suspense: the flow page reads ?id= and ?step= with useSearchParams.
export default function Page() { return <Suspense fallback={null}><InterviewView /></Suspense>; }
