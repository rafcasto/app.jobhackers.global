# UX assessment: Refactoring UI + Lean UX

Scope: the whole portal UI (`app/` and `components/`, 122 `.tsx` files). This pass changes no features. Nothing was added and nothing was removed. It is visual-system and accessibility polish only.

To re-run the audit at any time (it gives a repeatable score, so you can track progress):

```bash
node scripts/ux-audit.mjs --label now
```

Raw output: [audit-before.txt](audit-before.txt) · [audit-after.txt](audit-after.txt) (plus `.json`).

## 1. Scores, before and after

| Principle | Before | After | What moved it |
|---|---|---|---|
| Typography | **4.4** | **10** | 93 hard-coded `text-[Npx]` sizes became tokens. 18 sizes below 12px were raised to 12px. |
| Spacing | 8.2 | 8.8 | 42 cards moved from 20px to 24px padding. Page intros now stop at a readable line length. |
| Color | 8.4 | 9.7 | 10 text spots that failed contrast (`mute-2`, 2.6:1) now use `mute` (4.8:1). Amber, green and black colours from Tailwind's defaults were swapped for brand tokens. One broken class was fixed. |
| Depth | 9.8 | 10 | Every shadow now uses the `jh-1/2/3` elevation scale. |
| Accessibility | 9.4 | 9.4 | Framed textareas got a visible focus ring (see the note on what the audit can't see). |
| **Overall** | **8.0** | **9.6** | Weighted drift points went from 196 to 45. |

### What I reviewed by hand (things the audit can't catch)

| Check | Before | After |
|---|---|---|
| Hierarchy survives the blur test | ✅ Good. There is already one `PageHeader`, and labels are kept quiet | ✅ |
| Works in greyscale | ✅ Red only marks the primary action and the active nav item | ✅ |
| Text width constrained | ⚠️ Page intros ran the full 1,100px column | ✅ `max-w-prose` plus relaxed line height |
| One type scale | ❌ 15px, 13px, 11px, 10px, 17px and 19px were all hard-coded | ✅ Tailwind scale plus two named brand steps (`text-label` 13px, `text-ui` 15px) |
| Semantic colours in the system | ❌ Caution used Tailwind's amber and success used ad-hoc green | ✅ `jh-warn`, `jh-warn-dot`, `rb-green-soft` |
| Shadows match elevation | ⚠️ Modals used `shadow-xl` and sticky bars used `shadow-sm` | ✅ Modals use `jh-3`, sticky bars `jh-2`, raised items `jh-1` |
| Backdrops not pure black | ❌ `bg-black/40` | ✅ `bg-jh-ink/40` (tinted) |
| Sidebar on short screens | ❌ The nav could clip with no scroll | ✅ The nav scrolls and the account group stays pinned |

## 2. What changed (by file group)

- **Tokens:** `tailwind.config.ts`, `app/globals.css` and `design-system/colors_and_type.css`
  - Added the `fontSize.label` and `fontSize.ui` steps.
  - Added the `jh.warn`, `jh.warn-dot` and `rb.green-soft` colours.
  - Documented that `mute-2` is for decoration only.
- **Typography:** across about 40 components
  - `text-[15px]` became `text-ui`, and `text-[10/11px]` became `text-xs`.
  - In `FirstScoreView`, the landing feature cards and `Segmented`, one-off sizes snapped to the scale.
- **Contrast:**
  - Files touched: `MessagingView`, `shared`, `PipelineRow`, `TrackerView`, `ReportPanels` and `SectionList`.
  - Text set in `mute-2` became `mute`.
  - Chevrons and `·` separators stay in `mute-2`, because they are decoration.
- **Bug:**
  - `SponsorSweep` used `bg-rb-green/15`, a class that doesn't exist, so the "licensed" badge rendered with no tint.
  - It now uses `bg-rb-green-soft`.
- **Focus:** the `AiHunt` and `CvIngest` textarea frames now use the same red focus ring as `.field`.
- **Spacing:** `card … p-5` became `p-6` everywhere, and so did `OnboardingBanner`.
- **Layout:**
  - `PageHeader` intro now has `max-w-prose leading-relaxed`.
  - `DesktopChrome` nav now has `overflow-y-auto`.

## 3. Remaining items (left on purpose)

- **Leftover spacing points:** 84 `odd-space` hits remain. Most are `py-0.5`/`mt-0.5` optical nudges on pills and icons, and the 20px mobile gutter (`px-5`). Changing them would shift the layout for no gain.
- **Accessibility, focus (3):**
  - In `AiHunt` and `CvIngest`, the textareas use `outline-none`, but their frame now shows a focus-within ring. The audit can't see that.
  - In `CommandPalette`, the input is the dialog's only field and is autofocused.
- **Accessibility, click handlers (3):** these are dialog backdrop click-to-close handlers. Keyboard users already close the dialog with Esc.
- **One contrast hit is a false positive:** the `TrueNorthStatement` eyebrow (`mute-2` on ink) measures about 6.6:1, which passes.
- **Off-palette colour:** `bg-sky-500` is still used as the "verify" dot in `ReportPanels`. That is a brand decision, since there is no neutral-blue token yet.

## 4. Lean UX: what these changes should do for users

This polish rests on assumptions about user behaviour. We should state them so they can be checked, not just assume they're true.

| # | Assumption (risk × uncertainty) | Hypothesis | Signal that it's validated | Smallest test |
|---|---|---|---|---|
| H1 | Low-contrast meta text (cold follow-ups, unscored "—", tab counts) gets missed. *High risk, medium uncertainty* | We believe follow-up actions on **cold** threads will rise if job seekers can read the urgency label on Messaging. | Share of cold threads opened within 7 days: **+15%** over 4 weeks | Compare analytics from before and after deploy, plus 5 users scanning the screen for 5 seconds ("which thread needs you?") |
| H2 | Full-width intros don't get read. *Medium, high* | We believe first-run users will need fewer back-and-forths on Today and Profile if page intros sit at a readable measure. | First-session time to the first saved profile section: **−10%** | Moderated walkthrough with 5 new users, on a recording |
| H3 | Clipped sidebars hide nav on 13" laptops. *High, low* | We believe nav to lower groups (Tools, Admin) will rise on viewports under 760px tall. | Page views of bottom-group routes from short viewports > 0 (currently suspected ≈ 0) | Split route analytics by viewport height |
| H4 | A visible focus ring on the AI textareas helps keyboard users. *Medium, medium* | We believe keyboard users will start AI Hunt without a mouse more often. | Hunts started with Enter / total hunts | Event property `via: "enter" \| "click"` |

These need to be agreed before the data comes in: "validated" means hitting the threshold above, measured over 4 weeks after deploy. Any hypothesis that misses gets its change reconsidered, not explained away.

**Lean UX process score: 4/10 → target 10/10.** The design system is already strong, but there's no hypothesis log, no analytics on outcomes, and no weekly test with users. To reach 10:

1. Add the H1–H4 events.
2. Run a 30-minute test with 5 users every week.
3. Keep this file as the experiment log.
