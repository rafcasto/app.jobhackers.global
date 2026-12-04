# JobHackers web — design score

Scored 2026-12-03 against two rubrics, from the code (`app/globals.css`, `tailwind.config.ts`, `components/**`) and the audit greps below. The recommendation that preceded the build is `docs/UX_RECOMMENDATION.md`; the system every value comes from is `DESIGN_SYSTEM_JOBHACKING.md`. Not yet checked: a rendered pass at 390 px and 1280 px in a browser — do that before launch.

## Refactoring UI — 9 / 10

| Principle | Score | Evidence | To reach 10 |
|---|---|---|---|
| Visual hierarchy | 9 | `.label` Roboto 500 13 mute over 15 ink values; stat rows put the number at 30 px and the formula at 14 mute; one bold element per panel (the question, the funnel count) | — |
| Spacing & sizing | 9 | Every new value on 4 / 8 / 12 / 16 / 24 / 32; `space-y-8` between list sections, `space-y-3` inside; `max-w-prose` on asks and notes; 1200 px column | Three inherited off-scale values: `Segmented` (`px-1.5 py-1.5 gap-1.5`), `MobileChrome` (`gap-1.5`), `SectionsPage` (`mt-1.5`). The system marks them "fix when touched" |
| Typography | 9 | Two families (Poppins display, Roboto body); scale 12 · 14 · 15 · 18 · 24 · 30 · 36; mono only on counts, ranks, dates; `text-wrap: balance` on `h1` and the statement | — |
| Colour | 9 | Blue-tinted greys (`#6b7280`, `#3a3f4d`, `#191c27`), paper not white; **one red per screen** (the header's primary; empty-state actions are secondary; the Settings danger link is quiet until hover); calibration is a word, never colour alone | Dark mode is out of scope for the portal |
| Depth & shadows | 10 | `.card` at `shadow-jh-1`; the sheet and the docked coach at `shadow-jh-3`; navigation flat; the mobile coach moved from a floating button into the header | — |
| Images & icons | 8 | Lucide 1.5 stroke throughout, 20 px in chrome, 16 px in rows; `aria-hidden` beside text; empty states are a title, one sentence and one action | An illustration in the empty states (the brand's divider art), if the system is extended to allow it |
| Layout & composition | 9 | Left-aligned everywhere; centred only the login card and empty states; rows under hairlines on every list, never a table | — |

**Audit greps (all clean except where noted):**
- Red per file after fixes — one `btn-primary` or one genuine negative (`role="alert"` line, over-limit counter, *below* calibration) per screen. Composer dock + page is the documented coach exception.
- `jh-mute-2` on readable text — none (only the row chevron, the dark card's eyebrow, the unscored dash).
- `rounded-[…]`, `rounded-2xl`, arbitrary `text-[Npx]` beyond 11 / 13 / 15 — none.
- Shadows — `shadow-jh-1` via `.card`, `shadow-jh-3` in `Sheet` only.

## Top-design — 7.3 / 10 (recommendation said 7.1; execution delivered it)

| Category | Weight | Score | Why |
|---|---|---|---|
| Typography | 25 % | 7 | Two 10:1 moments shipped: the True North statement (23 / 12) and the funnel counts (36 / 12). Brand faces, not foundry faces, by decision |
| Composition | 25 % | 7 | Rail + content asymmetry; the statement card; the stage strip's seven cells; generous paper. No grid breaks, by decision |
| Motion | 20 % | 7 | One choreographed moment — the funnel bars settle in over 600 ms on `cubic-bezier(0.16,1,0.3,1)`, 60 ms stagger, none under reduced motion. Sheet-in 180 ms. Otherwise still |
| Colour | 15 % | 8 | The red budget is the signature; ink on mist for every bar; green only for a met benchmark |
| Details | 15 % | 8 | Branded `::selection`; global focus ring; every list has a designed empty state; medians print their censoring; the counter turns red only over the limit; drafts never send |

A 9 would need a foundry display face, viewport-filling type and scroll choreography — the moves of a site you visit once, not a tool you open forty times a week. The target was 7–8 with zero friction; that is where it landed.

## What to check in a browser before launch

1. 390 × 844: Tracker stage strip wraps to 4 + 3; Dashboard rows show the benchmark line under the formula; the coach opens from the header icon as a bottom sheet.
2. 1280 × 800: the composer docks right while Messaging stays scrollable beside it; Esc closes it; focus returns to the row.
3. Funnel settle animation plays once on load and not at all with *Reduce motion* on.
4. The LinkedIn counter crosses 300 → red, `role="alert"`; back under → mute.
