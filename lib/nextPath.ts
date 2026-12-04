/** A `?next=` target that is one of our own paths — no scheme, no host, no protocol-relative `//`. Anything else lands on /today. */
export function safeNextPath(v: string | null | undefined, fallback = "/today"): string {
  if (!v || !v.startsWith("/") || v.startsWith("//") || /[\s\\]/.test(v) || /^\/[^/?#]*:/.test(v)) return fallback;
  return v;
}
