"use client";

import { Suspense } from "react";
import { notFound, useParams } from "next/navigation";
import CompassPage from "@/components/compass/CompassPage";
import { findPageByHref } from "@/lib/compass/sections";

// Profile — career-ops' config/profile.yml + modes/_profile.md: /profile/narrative, /profile/targets.
export default function Page() {
  const { page } = useParams<{ page: string }>();
  const def = findPageByHref(`/profile/${page}`);
  if (!def || def.group !== "profile") notFound();
  return <Suspense fallback={<p className="text-jh-mute animate-pulse">Loading…</p>}><CompassPage page={def.key} /></Suspense>;
}
