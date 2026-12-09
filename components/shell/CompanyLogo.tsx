"use client";

import { useState, useSyncExternalStore } from "react";
import { companyInitials, monogramHue } from "@/lib/shell/careerops/company";

/** Company logos on/off, per browser (career-ops' web Config › logos, default on). */
export const LOGOS_KEY = "jh:logos";
const LOGOS_EVENT = "jh-logos-changed";
const subscribe = (cb: () => void) => { window.addEventListener(LOGOS_EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(LOGOS_EVENT, cb); window.removeEventListener("storage", cb); }; };
const readOn = () => { try { return localStorage.getItem(LOGOS_KEY) !== "off"; } catch { return true; } };
export function useLogosOn() { return useSyncExternalStore(subscribe, readOn, () => false); }
export function setLogosOn(on: boolean) { try { localStorage.setItem(LOGOS_KEY, on ? "on" : "off"); } catch { /* blocked storage: this visit only */ } window.dispatchEvent(new Event(LOGOS_EVENT)); }

// career-ops' web CompanyLogo (components/company-logo.tsx; company.ts's initials and hue, vendored): a deterministic
// colored monogram is always drawn — SSR-safe, offline — and the real favicon (/api/logo, resolved by company name)
// fades in over it once loaded. Any failure leaves the monogram.
export default function CompanyLogo({ name, size = 20, className = "" }: { name: string; size?: number; className?: string }) {
  const on = useLogosOn();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const hue = monogramHue(name);
  const radius = Math.max(4, Math.round(size * 0.28));
  const showImg = on && !!name?.trim() && !failed;
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ring-1 ring-jh-ink/5 ${className}`} style={{ width: size, height: size, borderRadius: radius }} aria-hidden="true">
      <span className="absolute inset-0 flex items-center justify-center font-semibold leading-none text-white"
        style={{ background: `linear-gradient(135deg, hsl(${hue} 55% 48%), hsl(${(hue + 28) % 360} 52% 38%))`, fontSize: Math.round(size * 0.42), letterSpacing: "-0.02em" }}>
        {companyInitials(name)}
      </span>
      {showImg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/logo?company=${encodeURIComponent(name)}`} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full bg-white object-contain transition-opacity duration-200"
          style={{ opacity: loaded ? 1 : 0, padding: Math.max(1, Math.round(size * 0.1)) }} />
      )}
    </span>
  );
}
