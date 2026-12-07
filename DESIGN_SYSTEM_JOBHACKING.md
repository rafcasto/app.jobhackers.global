# JobHacking — design system

The visual system the JobHackers portal is built from. Every value here is one the code uses; when this document and the code disagree, the code is right — fix the document.

**Sources of truth, in order.** `design-system/colors_and_type.css` (the brand tokens, including the full font set the marketing site uses) → `tailwind.config.ts` (the tokens the app uses, as Tailwind) → `app/globals.css` (the component classes) → the components named in §13.

---

## 1. Principles (the house rules)

1. **One button system** — `.btn-*`. No inline-styled buttons, no second recipe.
2. **Labels recede, values lead** — `.label` is Roboto 500 13px mute; the value is 15px ink.
3. **Radii 4 / 8 / 12 / 16 / 24 only**; a nested radius is ≤ outer − padding.
4. **Red is budgeted** — the primary action, the active nav item, and a genuine negative state. Nothing else. One red button per screen.
5. **Readable text is never `jh-mute-2`** (2.9 : 1 on white). The floor is `jh-mute` (4.8 : 1).
6. **Icon-only controls are `.icon-btn` with `aria-label`**; every target is ≥ 44px (40px with the `-m-2` tight convention).
7. **Lucide icons at 1.5 stroke**, `aria-hidden` when text sits beside them. No emoji in UI.
8. **Spacing on scale** — 4 / 8 / 12 / 16 / 24 (then 32 / 48). Groups > within-group, always.
9. **Depth is rare** — the content card and the sheet float; navigation (sidebar, rail) is flat.
10. **No second tab system** — reuse `Segmented` and `Sheet`.
11. **A score is information, never a verdict colour** — ink at or above the apply line, mute below, never red.

---

## 2. Colour

### 2.1 Tokens (`--jh-*`, Tailwind `jh-*`)

| Token | Hex | Role |
|---|---|---|
| `jh-red` | `#e12120` | Primary action · active nav · genuine negative |
| `jh-red-hover` | `#8a0016` | Hover/active of anything red |
| `jh-ink` | `#191c27` | Headings · primary text · the dark statement card · progress and funnel fills |
| `jh-body` | `#3a3f4d` | Body grey for prose (`text-jh-body`) |
| `jh-red-soft` | `#f6e0e3` | Active nav row background, the confirm band |
| `jh-paper` | `#fafafa` | Page background |
| `jh-mist` | `#f3f5fa` | Hover rows · segmented track · the member's own block · bar tracks |
| `jh-line` | `#e6e8ef` | Dividers, 1px borders |
| `jh-line-2` | `#d4d8e2` | Stronger border (field hover, the sheet's drag handle) |
| `jh-mute` | `#6b7280` | Secondary text — the **floor** for readable text |
| `jh-mute-2` | `#9aa0ad` | Placeholders, disabled, decorative icons (the row chevron, the unscored dash) **only** |

One brand signpost colour is used for UI state: `rb-green-dark` `#2f7a3a` — done, saved, a met benchmark, "still open". The marketing site's other topic colours are not in the app.

White is the surface of cards, the sidebar, the sheet and the header; paper is the page behind them.

### 2.2 The red budget, concretely

| Red goes on | Red never goes on |
|---|---|
| The one `.btn-primary` on the screen (Save · Evaluate · Scan now · Add contact · Send in the practice sheet) | Eyebrows (`.eyebrow` is mute) |
| The shell's active nav row / bottom tab (`bg-jh-red-soft text-jh-red` / `text-jh-red`), and the active row in a section rail | Found / positive states (those are `rb-green-dark` or ink) |
| A genuine negative: a validation line, a count over its limit, a closed posting, an offer under the floor, a failed fetch, *Danger* actions | Counts, progress fills, bars (ink), a careers link, a low score |
| The `Segmented` alert badge (things due) | A stage pill (always neutral) |

Grey state glyphs: `✓ Check text-rb-green-dark` · `◐ CircleDashed text-jh-mute` · `○ Circle text-jh-mute-2`. Partial is **not** red.

### 2.3 Contrast floors

- Text < 18px on white or paper: ≥ 4.5 : 1 → `jh-ink`, `jh-body`, `jh-mute`. Never `jh-mute-2`.
- Text on `jh-ink` (the statement card): white for values, `white/55` for placeholders, `jh-mute-2` only for the eyebrow.

---

## 3. Typography

Two families, loaded locally from `public/fonts` (`@font-face` in `globals.css`): **Poppins** (display: headings, buttons, nav, labels that are names) and **Roboto** (body). Mono (`font-mono`, the system stack) for counts, dates, scores, ranks — always `tabular-nums`.

| Role | Recipe |
|---|---|
| `h1` | Poppins 700, 30 → 36px (`text-3xl md:text-4xl`), `text-wrap: balance` |
| `h2` | Poppins 600, 24 → 30px; inside components a section heading is `h2.text-lg` with its icon |
| `h3` | Poppins 600, 20px; a sheet title is `h3.text-lg` |
| Row title | `font-display text-[15px] font-semibold text-jh-ink` |
| Row line | `text-sm text-jh-mute` |
| Body / prose | Roboto 15px `text-jh-body`; Markdown through `prose prose-sm` with display headings |
| `.eyebrow` | Poppins 600 13px, uppercase, tracking 0.08em, mute |
| `.section-label` | Poppins 600 12px, uppercase, tracking 0.08em, mute — group headings, list headings (with a mono count), sheet eyebrows |
| `.label` | Roboto 500 13px mute, `mb-1.5` |
| `.stat-value` | Poppins 600 30px ink — Analytics' rates and lead times |
| `.funnel-count` | Poppins 600 36px ink — the funnel; with its 12px label, one of the two large-type moments |
| `.goal-statement` | Poppins 600 19 → 23px, white on ink — the target statement on Profile › Targets |

Measure: prose at `max-w-prose`; a page intro and a sheet description are `text-sm text-jh-mute`.

---

## 4. Space, shape, depth, motion

- **Spacing:** 4 / 8 / 12 / 16 / 24 / 32 / 48. `space-y-8` between list sections, `space-y-3` inside one, `gap-3` in a row, `p-5` in a card.
- **Radii:** `xs` 4 (segmented inner) · `sm` 8 (buttons, fields, rows, nav) · `md` 12 (`.card`, the member's block) · `lg` 16 (the sheet) · `xl` 24 (the statement card) · `pill` 999.
- **Shadows:** `shadow-jh-1` on `.card`; `shadow-jh-3` on the sheet. Navigation is flat.
- **Motion:** colour transitions only, 200ms ease-out, on hover and active. Three exceptions, each once: the sheet slides in (`animate-sheet-in`, 180ms); the funnel bars settle in from zero (`.jh-settle`, 600ms `--ease-expo-out`, 60ms stagger a row); a thinking dot pulses while a mode streams. All off under `prefers-reduced-motion`.
- **Focus:** global `:focus-visible` — 2px red at 40%, 2px offset — never removed.

---

## 5. Core classes (`app/globals.css @layer components`)

```
.btn            inline-flex gap-2 font-display font-semibold rounded-sm px-4 py-3 text-[15px] border
.btn-sm         px-3 py-2 text-sm
.btn-primary    bg-jh-red text-white hover:bg-jh-red-hover           — ONE per screen
.btn-secondary  bg-white text-jh-ink border-jh-ink hover:bg-jh-ink hover:text-white
.btn-ghost      bg-transparent text-jh-red px-2                        — the sheet footer's secondary / danger
.icon-btn       inline-grid h-10 w-10 place-items-center rounded-sm text-jh-mute hover:bg-jh-mist hover:text-jh-ink
.icon-btn-danger hover:text-jh-red          .icon-btn-tight -m-2
.link           font-display font-semibold text-jh-red hover:underline
.quiet          text-sm text-jh-mute hover:text-jh-ink hover:underline  — Back · Cancel · End the round
.card           bg-white border border-jh-line rounded-md shadow-jh-1
.fact           rounded-sm border bg-jh-mist/40 p-3 text-sm text-jh-body — a read-only note, a warning that isn't an error
.field          w-full rounded-sm border px-4 py-3 text-[15px]; hover border-jh-line-2; focus border-jh-red + ring
.label          block font-medium text-[13px] text-jh-mute mb-1.5
.eyebrow        .section-label (see §3)
.pill           inline-flex gap-1.5 rounded-pill px-3 py-1 text-xs font-semibold
.pill-visible   bg-jh-mist text-jh-ink      — a fact (the admin tag)
.pill-neutral   bg-jh-mist text-jh-mute     — a qualifier: a state, a decision, a reply type, a contact type
.rows / .row    divide-y border-t  /  grid min-h-[44px] items-start gap-3 py-2   — the one list (§8)
.stat-value / .funnel-count                 — §3
```

Fields: `h-11 py-0` for an input, `resize-none text-[15px]` for a textarea, `font-mono` for a number. A native `select.field` gets the chevron from `globals.css`.

---

## 6. Icons

Lucide, 1.5 stroke, 20px in chrome and 16px in rows, `aria-hidden` beside text. One page, one glyph: the nav row and the page's sections share it (`lib/compass/sections.ts`, `lib/nav.ts`). Actions: `Plus` add · `Sparkles` evaluate · `Globe` fetch · `Radar` scan · `Inbox` to the inbox · `Copy` · `Download` · `Printer` · `ExternalLink` opens elsewhere · `Check` saved/done · `X` close/dismiss · `ChevronRight` row affordance (`text-jh-mute-2`, decorative) · `ArrowLeft` back · `Send`.

---

## 7. Layout and shell

| Measure | Value |
|---|---|
| Sidebar | 232px fixed, white, `border-r`, `p-4`; brand at top, grouped rows, Settings · Sign out at the bottom under a hairline |
| Content column | `max-w-[1200px]`, `px-5 py-6` → `md:px-12 md:py-11`; `pb-28` on a phone for the tab bar |
| Mobile header | 56px sticky, brand left, icon-only Settings and Sign out right |
| Bottom tab bar | 58px + safe area, four tabs: Today · Explore · Pipeline · Profile; active tab red |
| Sectioned page rail | 232px sticky beside the content on `md+`; on a phone the overview is the page and a section drills in |
| Docked sheet | 440px right lane on `sm+`, full height, `border-l`, no scrim, the page beside it stays live |

Breakpoints as Tailwind: `sm` 640 · `md` 768 · `lg` 1024. The rail / drill-in switch is `md`.

**Navigation rows — one recipe** (`DesktopChrome` · `SectionList`): `flex items-center gap-3 rounded-sm px-3 min-h-[44px] font-display font-semibold text-sm`; active `bg-jh-red-soft text-jh-red`; else `text-jh-mute hover:bg-jh-mist hover:text-jh-ink`. Group heading `.section-label px-3 pb-1`, 16px between groups, 4px within.

**Page header** (`PageHeader`): `.eyebrow` → `h1.mt-1` → `p.mt-2.text-sm.text-jh-mute` intro, with an actions slot that drops under the text below `sm`. The portal's eyebrow is *JobHacking*.

**The sectioned page** (`SectionsPage` + `SectionList` + `SectionPanel`): rail or overview rows → the open section's `card p-5` holding the fields and one Save; `?section=` is the state; prev / next at the bottom on a phone; a progress line "n of m sections" in ink, never red.

---

## 8. Row grammar — the portal's one list

Every list — tracker rows, contacts, Explore results, the application kit, Analytics' rates — reads as **rows under a hairline** (`ol.rows > li.row`), never a table, never cards for one list and rows for another.

```
grid-cols-[minmax(0,1fr)_auto]         name (15/600 ink) + line (14 mute)  ·  action / chevron
grid-cols-[2.5rem_minmax(0,1fr)_auto]  score (mono) · name + line · pill · "12 d" · chevron   (tracker)
grid-cols-[5.5rem_minmax(0,1fr)]       date (mono) · what happened                              (timeline, thread)
```

- The whole row is the target (`button` or `Link` with `-mx-2 px-2 rounded-sm hover:bg-jh-mist/60`); a secondary action sits right as `btn-secondary btn-sm`, an icon action as `.icon-btn`.
- Lists group under `SectionHeading` (`h3.section-label` + a mono count), `space-y-8` between groups.
- **Empty state** (`EmptyState`): centred, `max-w-md py-6`; a title (15/600 ink), one sentence (14 mute), at most two actions — `btn-secondary btn-sm`, never primary. Empty is a good state and reads like one ("Nothing due. Go live your life.").
- A **stage strip** (Pipeline › Tracked applications) and a **funnel** (Analytics) are the two places a count is large: the strip's cells are `text-2xl` over a `.section-label`; the funnel's rows are `.funnel-count` beside an ink bar on a mist track.

---

## 9. The statement card (target statement)

`TrueNorthStatement`: `rounded-xl bg-jh-ink px-6 py-6 md:px-8 md:py-7 text-white`, a 240px `Navigation` glyph at `white/5` bleeding off the corner, `eyebrow text-jh-mute-2`, then one sentence in `.goal-statement` whose blanks are links (italic, `text-white` filled / `text-white/55` placeholder, underline on hover) to the section that fills them. One sentence, one template; the only element that uses all three levers (dark, large, bold).

---

## 10. Sheet (`components/tracker/Sheet.tsx`)

The one modal. Bottom sheet on a phone (`max-h-[92dvh]`, drag handle, `rounded-t-lg`), centred on `sm+` at `size` sm 24rem · md 28rem · lg 36rem; or `dock="right"` (440px lane, no scrim, the page stays interactive) and `dock="wide"` (the viewport). Header: optional ← · `.section-label` eyebrow · `h3.text-lg` title · description · `headerActions` · ×. Body scrolls. Footer sticky: `SheetFooter` = [danger ghost, far left] [secondary ghost] [**primary**]. `dirty` makes a backdrop click a no-op; Esc and × still close. One stack: only the top sheet takes Esc and Tab, only the bottom one paints the scrim. Destructive confirmation is a `ConfirmBand` inside the sheet (`bg-jh-red-soft`, the one red button), never a modal on a modal.

## 11. Segmented (`components/shell/Segmented.tsx`)

White active pill on a mist track, `rounded-sm p-1` outside, `rounded-xs` inside, 36px tall, Poppins 600 14px; optional badge — grey count, or `alert` (the one red) for things due. Used for every view switch (the tracker filters, Messaging's lists, the row's Status · Evaluation · Kit · Interview, Discover's New roles · Boards).

## 12. The draft sheet (`components/pipeline/kit/DraftSheet.tsx`)

Every mode that produces a document uses one shape, docked right, `size="lg"`: a `.fact` warning when cv.md is missing → the member's inputs (`.label` + `.field`) → the output as `prose prose-sm` (a blockquote is a ready-to-paste answer) → Copy · Download .md · Print / PDF (when saved) as `btn-secondary btn-sm`. Footer: **Run / Draft again** primary, *Save to this row* secondary. A streaming draft shows the pulsing dot and one line of what it is reading. The practice sheet is the exception: a transcript (the member's turns in `rounded-md bg-jh-mist px-4 py-3` with a "You" label, the interviewer's as prose) and a composer whose Send is the one red.

### The print view (`app/print/[id]`)

`.print-doc`: 190mm column, Roboto 10.5pt / Poppins headings, `h2` uppercase with a 1px ink rule, A4 with 16/18mm margins; `.print-chrome` (Pipeline ‹ · title · **Print / Save as PDF**) hides on paper. Nothing else on the page.

---

## 13. Accessibility checklist

- Every icon-only control has `aria-label`; every target ≥ 44px (40 with `-m-2`).
- `role="alert"` on genuine errors and the over-limit counter; `role="status"` on saved / copied / open-posting lines; `aria-live="polite"` on a streaming region.
- Focus: visible ring everywhere; the sheet moves focus in, traps Tab, returns it to the opener.
- State is never colour alone: a glyph and text accompany every colour (done ✓, the calibration word beside a rate, "UNDER YOUR WALK-AWAY FLOOR" in words).
- Contrast floors in §2.3; mono numbers `tabular-nums`.

## 14. Do / don't

| Do | Don't |
|---|---|
| One `.btn-primary` per screen | A second red thing because it "matters" |
| Rows under hairlines for every list | A table, or cards for one list and rows for another |
| `Sheet` for every modal; `Segmented` for every toggle | A second modal, a second tab system |
| A score in mono — ink ≥ 4.0, mute below | A red score, a coloured band |
| A sentence of plain English in an empty state | A dashed box with an icon |
| Mute help under a field, `.fact` for a caveat | Tooltips |
| Name the thing the member does: Evaluate, Draft, Scan, Classify | Name a persona |

## 15. Where it lives

| | |
|---|---|
| `design-system/colors_and_type.css` | Brand tokens and the full font set (the marketing site's reference) |
| `public/fonts/` | The Poppins and Roboto weights the app loads |
| `tailwind.config.ts` | `jh-*` colours and `rb-green-dark`, `font-display` / `font-body`, radii, shadows, `sheet-in` |
| `app/globals.css` | `@font-face`, `:root` tokens, element defaults, the classes in §5, the focus ring, `.goal-statement`, the select chevron, `.jh-settle`, the print view |
| `components/shell/` | `PageHeader` · `Segmented` · `DesktopChrome` · `MobileChrome` |
| `components/profile/` | `SectionsPage` · `SectionList` · `Identity` |
| `components/compass/` | `CompassPage` (every Profile, Portals, CV and Story bank page) · `SectionPanel` · `TrueNorthStatement` (the target statement) |
| `components/tracker/Sheet.tsx` | `Sheet` · `SheetFooter` · `ConfirmBand` |
| `components/pipeline/shared.tsx` | `ScoreMark` · `StatePill` · `Mono` · `EmptyState` · `SectionHeading` |
| `components/pipeline/kit/` | `DraftSheet` and every draft on it; `PracticeSheet` |
