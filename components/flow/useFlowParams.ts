"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** The flow pages keep their place in the URL (?id=, ?step=). `hrefWith` builds a link to this page with some params
 *  changed (null drops one); `run` is a one-shot hand-off, so every link drops it. Callers sit inside <Suspense>. */
export function useFlowParams() {
  const pathname = usePathname();
  const params = useSearchParams();
  const hrefWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("run");
    for (const [k, v] of Object.entries(changes)) { if (v === null) next.delete(k); else next.set(k, v); }
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return { params, hrefWith };
}
