// The facts the Privacy Policy and Terms of Service state about who runs JobHackers. Set them once here (or through the
// env vars) before publishing — Google's OAuth verification and Microsoft's publisher review read these pages.

export const LEGAL = {
  /** The legal entity that operates the service (company name, or your own name as a sole trader). */
  entity: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "JobHackers Global",
  /** Product name as members know it. */
  product: "JobHackers",
  site: "app.jobhackers.global",
  /** A mailbox someone reads — privacy requests and legal notices go here. */
  contactEmail: process.env.NEXT_PUBLIC_LEGAL_EMAIL || "privacy@jobhackers.global",
  /** e.g. "New Zealand", "England and Wales", "the State of Delaware, USA". Null → a neutral clause. */
  governingLaw: process.env.NEXT_PUBLIC_LEGAL_GOVERNING_LAW || null,
  /** Minimum age to hold an account. */
  minAge: 16,
  /** Shown as "Last updated" on both pages — change it whenever either text changes. */
  updated: "24 December 2026",
} as const;
