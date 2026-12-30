"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ARTEFACTS_IMPORT_HREF } from "@/lib/nav";
import { ArrowRight, Check, X } from "lucide-react";
import { SETUP_BANNER_KEY, bannerStaysDismissed, setupBannerDismissKey } from "@/lib/shell/careerops/setup-banner.mjs";
import type { Workbook } from "@/lib/pipeline/types";
import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";

// career-ops' web onboarding banner (components/onboarding-banner.tsx; the dismiss rule, setup-banner.mjs, vendored):
// when setup is incomplete — what doctor.mjs reports missing: cv.md, config/profile.yml, modes/_profile.md,
// portals.yml — say what is still needed. Dismissing hides it until a different set is missing. Upstream's button
// opens the assistant to fill the files in conversation; this app has no assistant, so each item links to its page,
// and Intake reads your documents into proposals for all of them at once.

const ITEMS: { path: string; label: keyof typeof ADDING_TEXT; page: keyof typeof ADDING_TEXT; href: string; missing: (w: Workbook | null) => boolean }[] = [
  { path: "cv.md", label: "adding.start.we-fill-your-profile-from-it", page: "adding.start.import-your-cv-linkedin", href: ARTEFACTS_IMPORT_HREF, missing: (w) => !w?.["master-cv"]?.cv?.trim() },
  { path: "config/profile.yml", label: "adding.start.roles-level-pay-location", page: "adding.start.set-your-targets", href: "/profile/targets", missing: (w) => !w?.roles?.role?.trim() && !w?.roles?.archetypes?.trim() },
  { path: "modes/_profile.md", label: "adding.start.how-you-introduce-yourself", page: "adding.start.write-your-headline-story", href: "/profile/narrative", missing: (w) => !w?.headline?.headline?.trim() && !w?.story?.story?.trim() },
  { path: "portals.yml", label: "adding.start.so-find-jobs-has-somewhere-to", page: "adding.start.add-companies-to-watch", href: "/profile/target-companies?section=tracked", missing: (w) => !w?.tracked },
];

/** doctor's `missing`, read off the workbook. */
export function setupMissing(workbook: Workbook | null) { return ITEMS.filter((i) => i.missing(workbook)); }

const noSubscribe = () => () => {};
const readStored = () => { try { return localStorage.getItem(SETUP_BANNER_KEY); } catch { return null; } };

export default function OnboardingBanner({ workbook, mailOn = false }: { workbook: Workbook | null; mailOn?: boolean }) {
  const tx = useText(ADDING_TEXT);
  const stored = useSyncExternalStore(noSubscribe, readStored, () => null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const missing = setupMissing(workbook);
  const paths = missing.map((i) => i.path);
  const key = setupBannerDismissKey(paths);
  if (missing.length === 0 || dismissedKey === key || bannerStaysDismissed(stored, paths)) return null;

  const done = ITEMS.length - missing.length;
  return (
    <section className="card relative p-6" aria-label="Finish setting up">
      <button type="button" onClick={() => { try { localStorage.setItem(SETUP_BANNER_KEY, key); } catch { /* this visit only */ } setDismissedKey(key); }}
        className="absolute right-3 top-3 text-jh-mute hover:text-jh-ink" aria-label="Dismiss"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
      <div className="flex flex-wrap items-baseline justify-between gap-2 pr-6">
        <h2 className="font-display text-xl text-jh-ink">{tx("adding.start.finish-setting-up")}</h2>
        <span className="font-mono text-sm text-jh-mute">{tx("adding.start.of-done", { done: String(done), count: String(ITEMS.length) })}</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-pill bg-jh-mist" role="progressbar" aria-valuemin={0} aria-valuemax={ITEMS.length} aria-valuenow={done} aria-label="Setup progress">
        <div className="h-full bg-rb-green-dark" style={{ width: `${(done / ITEMS.length) * 100}%` }} />
      </div>
      <p className="mt-3 max-w-xl text-sm text-jh-mute">{tx("adding.start.the-better-the-app-knows-you")}</p>
      <ol className="mt-3 space-y-1">
        {ITEMS.map((i) => {
          const isDone = !missing.includes(i);
          return (
            <li key={i.path}>
              <Link href={i.href} className="flex items-center gap-3 rounded-sm px-2 py-1.5 text-sm transition-colors duration-200 ease-out hover:bg-jh-mist">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-pill ${isDone ? "bg-rb-green-dark text-white" : "border border-jh-line-2 bg-white"}`} aria-hidden>{isDone && <Check className="h-3 w-3" strokeWidth={2.5} />}</span>
                <span className={isDone ? "text-jh-mute line-through" : "text-jh-ink"}>{tx(i.page)}</span>
                <span className="truncate text-xs text-jh-mute">{tx(i.label)}</span>
                <span className="sr-only">{isDone ? tx("adding.start.done") : tx("adding.start.to-do")}</span>
              </Link>
            </li>
          );
        })}
        {/* Optional: not counted in the steps above, and never keeps the checklist showing. */}
        <li>
          <Link href="/settings#s-mail" className="flex items-center gap-3 rounded-sm px-2 py-1.5 text-sm transition-colors duration-200 ease-out hover:bg-jh-mist">
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-pill ${mailOn ? "bg-rb-green-dark text-white" : "border border-jh-line-2 bg-white"}`} aria-hidden>{mailOn && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            <span className={mailOn ? "text-jh-mute line-through" : "text-jh-ink"}>{tx("adding.start.connect-your-email")}{" "}<span className="text-jh-mute">{tx("adding.start.optional")}</span></span>
            <span className="truncate text-xs text-jh-mute">{tx("adding.start.send-follow-ups-from-your-address")}</span>
            <span className="sr-only">{mailOn ? tx("adding.start.done") : tx("adding.start.to-do")}</span>
          </Link>
        </li>
      </ol>
      <div className="mt-4"><Link href={ARTEFACTS_IMPORT_HREF} className="btn-primary btn-sm">{tx("adding.start.import-my-cv-linkedin")}{" "}<ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden /></Link></div>
    </section>
  );
}
