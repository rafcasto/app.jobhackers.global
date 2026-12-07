"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { SETUP_BANNER_KEY, bannerStaysDismissed, setupBannerDismissKey } from "@/lib/shell/careerops/setup-banner.mjs";
import type { Workbook } from "@/lib/pipeline/types";

// career-ops' web onboarding banner (components/onboarding-banner.tsx; the dismiss rule, setup-banner.mjs, vendored):
// when setup is incomplete — what doctor.mjs reports missing: cv.md, config/profile.yml, modes/_profile.md,
// portals.yml — say what is still needed. Dismissing hides it until a different set is missing. Upstream's button
// opens the assistant to fill the files in conversation; this app has no assistant, so each item links to its page,
// and Intake reads your documents into proposals for all of them at once.

const ITEMS: { path: string; label: string; page: string; href: string; missing: (w: Workbook | null) => boolean }[] = [
  { path: "cv.md", label: "your CV", page: "CV", href: "/cv", missing: (w) => !w?.["master-cv"]?.cv?.trim() },
  { path: "config/profile.yml", label: "your profile — target roles, comp, location", page: "Targets", href: "/profile/targets", missing: (w) => !w?.roles?.role?.trim() && !w?.roles?.archetypes?.trim() },
  { path: "modes/_profile.md", label: "your personalization", page: "Narrative", href: "/profile/narrative", missing: (w) => !w?.headline?.headline?.trim() && !w?.story?.story?.trim() },
  { path: "portals.yml", label: "the companies to scan", page: "Tracked companies", href: "/portals?section=tracked", missing: (w) => !w?.tracked },
];

/** doctor's `missing`, read off the workbook. */
export function setupMissing(workbook: Workbook | null) { return ITEMS.filter((i) => i.missing(workbook)); }

const noSubscribe = () => () => {};
const readStored = () => { try { return localStorage.getItem(SETUP_BANNER_KEY); } catch { return null; } };

export default function OnboardingBanner({ workbook }: { workbook: Workbook | null }) {
  const stored = useSyncExternalStore(noSubscribe, readStored, () => null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const missing = setupMissing(workbook);
  const paths = missing.map((i) => i.path);
  const key = setupBannerDismissKey(paths);
  if (missing.length === 0 || dismissedKey === key || bannerStaysDismissed(stored, paths)) return null;

  return (
    <section className="relative rounded-md border border-jh-ink/20 bg-jh-mist p-5" aria-label="Finish setting up">
      <button type="button" onClick={() => { try { localStorage.setItem(SETUP_BANNER_KEY, key); } catch { /* this visit only */ } setDismissedKey(key); }}
        className="absolute right-3 top-3 text-jh-mute hover:text-jh-ink" aria-label="Dismiss"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
      <h2 className="font-display text-xl text-jh-ink">Let&rsquo;s finish setting you up</h2>
      <p className="mt-1.5 max-w-xl text-sm text-jh-mute">career-ops works best when it knows you. We still need {missing.map((i) => i.label).join(", ")}. <span className="text-jh-ink">No YAML to edit</span> — fill each in plain language, or let Intake read your CV and LinkedIn and propose them.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href="/intake" className="btn-primary btn-sm">Start with intake <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden /></Link>
        {missing.map((i) => <Link key={i.path} href={i.href} className="btn-secondary btn-sm">{i.page}</Link>)}
      </div>
    </section>
  );
}
