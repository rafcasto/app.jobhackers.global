"use client";

import { Suspense } from "react";
import { notFound, useParams } from "next/navigation";
import CompassPage from "@/components/compass/CompassPage";
import { findPage } from "@/lib/compass/sections";

export default function Page() {
  const { page } = useParams<{ page: string }>();
  const def = findPage(page);
  if (!def || def.group !== "artefacts") notFound();
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page={def.key} /></Suspense>;
}
