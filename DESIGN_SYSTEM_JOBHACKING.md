# JobHacking — design system

The visual system the JobHacking portal (Narrative · True North · Target companies · Story Bank · Master CV · LinkedIn profile · Settings, and the coach panel beside them) is built from. Extracted 2026-12-03 from the code and the UX docs; nothing here is new — every value is one the app already uses.

**Sources of truth, in order.** `design-system/colors_and_type.css` (the brand tokens) → `tailwind.config.ts` (the tokens as Tailwind) → `app/globals.css` (the component classes) → `docs/UX_AUDIT_COMPASS_TABS.md §0` (the house rules) → `docs/UX_PROFILE.md §3` and `docs/UX_JOBHACKING.md` (the portal's layout and row grammar). When this document and the code disagree, the code is right; fix the document.

---

## 1. Principles (the house rules)

From `docs/UX_AUDIT_COMPASS_TABS.md §0`, applied on every screen:

1. **One button system** — `.btn-*`. No inline-styled buttons, no second recipe.
2. **Labels recede, values lead** — `.label` is Roboto 500 13px mute; the value is 15px ink.
3. **Radii 4 / 8 / 12 / 16 / 24 only**; a nested radius is ≤ outer − padding.
4. **Red is budgeted** — the primary action, the active nav item, and a genuine negative state. Nothing else. One red button per screen.
5. **Readable text is never `jh-mute-2`** (2.9 : 1 on white). The floor is `jh-mute` (4.8 : 1); on the blue-grey tint the body grey is `jh-body`.
6. **Icon-only controls are `.icon-btn` with `aria-label`**; every target is ≥ 44px (40px with the `-m-2` tight convention).
7. **Lucide icons at 1.5 stroke**, `aria-hidden` when text sits beside them. Emoji only where the content is admin-authored.
8. **Spacing on scale** — 4 / 8 / 12 / 16 / 24 (then 32 / 48). Groups > within-group, always.
9. **Depth is rare** — the content card and the sheet float; navigation (sidebar, rail) is flat.
10. **No second tab system** — reuse `Segmented` and `Sheet`.

---

## 2. Colour

### 2.1 Tokens

Brand (`--jh-*`, Tailwind `jh-*`):

| Token | Hex | Role |
|---|---|---|
| `jh-red` | `#e12120` | Primary action · active nav · genuine negative |
| `jh-red-hover` | `#8a0016` | Hover/active of anything red |
| `jh-ink` | `#191c27` | Headings · primary text · the dark card · progress fill |
| `jh-body` | `#3a3f4d` | Default body grey; the only grey that passes 4.5 : 1 on the blue-grey tint |
| `jh-red-soft` | `#f6e0e3` | Red at 20 %, baked — active nav row background, confirm strip |
| `jh-blue-grey` | `#e2ebfb` | Secondary surface tint (entitlement card, "hidden" pill) |
| `jh-paper` | `#fafafa` | Page background |
| `jh-mist` | `#f3f5fa` | Hover rows · segmented track · the member's block in the coach · flash |
| `jh-line` | `#e6e8ef` | Dividers, 1px borders |
| `jh-line-2` | `#d4d8e2` | Stronger border (field hover, drag handle, share-doc underline) |
| `jh-mute` | `#6b7280` | Secondary text — the **floor** for readable text |
| `jh-mute-2` | `#9aa0ad` | Placeholders, disabled, decorative icons (the row chevron) **only** |

Rainbow signposting (`--rb-*`, Tailwind `rb-*`) — the brand's seven topic colours. In the portal only two are in use: `rb-green-dark` `#2f7a3a` (done state, saved line, met target) and `rb-violet` `#7a1ec2` (the "hidden market" pill). The rest — `rb-orange #f08a1c` · `rb-yellow #f5d000` · `rb-green-light #6bbf6b` · `rb-blue #0033cc` — exist for topic dots and dividers (`design-system/assets/divider-*.png`), not for UI state.

White is the surface of cards, the sidebar, the sheet and the header; paper is the page behind them.

### 2.2 The red budget, concretely

| Red goes on | Red never goes on |
|---|---|
| The one `.btn-primary` on the screen (Save · Continue · Send · Source my 40) | Eyebrows (`.eyebrow` is mute) |
| The shell's active nav row / bottom tab (`bg-jh-red-soft text-jh-red` / `text-jh-red`) | Section-rail active row — the shared `SectionList` still paints it red-soft; `docs/UX_AUDIT_JOBHACKING.md §0.3` names ink-on-mist as the fix |
| A genuine negative: a validation line under a field, a LinkedIn count over its limit, a search that failed, *Danger* actions | Found / suggested / positive states (those are `rb-green-dark` or ink) |
| The `Segmented` alert badge (open reminders) | Counts, progress fills (ink), a careers link |

Grey state glyphs: `✓ Check text-rb-green-dark` · `◐ CircleDashed text-jh-mute` · `○ Circle text-jh-mute-2`. Partial is **not** red.

### 2.3 Contrast floors

- Text < 18px on white: ≥ 4.5 : 1 → `jh-ink`, `jh-body`, `jh-mute`. Never `jh-mute-2`.
- Text on `jh-blue-grey`: `jh-body` (`jh-mute` drops to ~4.0 : 1 there).
- Text on `jh-ink` (the statement card): white for values, `white/55` for placeholders (≈ 5.9 : 1), `jh-mute-2` only for the eyebrow.
- Decorative strokes (the Navigation glyph on the statement card): `white/5`.

---

## 3. Typography

### 3.1 Families and weights

| Role | Family | Fallback | Weights loaded by the app (`app/globals.css`) |
|---|---|---|---|
| Display (`font-display`) | **Poppins** | Helvetica Neue, Arial, sans-serif | 400 · 500 · 600 · 700 · 800 |
| Body (`font-body`) | **Roboto** | Helvetica Neue, Arial, sans-serif | 400 · 500 · 600 (= Medium cut) · 700 |
| Mono (`font-mono`) | ui-monospace, SFMono-Regular, SF Mono, Menlo | — | counts, ranks, YAML, the CV editor **only** — never a label |

Fonts load locally from `/public/fonts` (`font-display: swap`); the complete families (Thin → Black, italics) live in `design-system/fonts/` for marketing surfaces. `html` is antialiased with `optimizeLegibility`; headings carry `letter-spacing: -0.01em`.

### 3.2 The app's heading scale

Global element styles in `app/globals.css` (the brand sheet's 48 / 36 / 30 is the marketing scale; the app runs one step smaller):

| Element | Mobile | ≥ md | Weight |
|---|---|---|---|
| `h1` | 30px (`text-3xl`) | 36px (`text-4xl`) | 700 |
| `h2` | 24px (`text-2xl`) | 30px (`text-3xl`) | 600 |
| `h3` | 20px (`text-xl`) | 20px | 600 |

In practice the portal overrides inside components: the **section heading** is `h2.text-lg` (18px) with its icon; a **sheet title** is `h3.text-lg`; a **share-document section** is `h2.text-xl` (20px).

### 3.3 Text roles

| Role | Class / recipe | Size · weight · colour |
|---|---|---|
| Eyebrow (page) | `.eyebrow` | Poppins 600 13px, `0.08em`, uppercase, **mute** |
| Section label (group heading, list heading, part line) | `.section-label` | Poppins 600 12px, `0.08em`, uppercase, mute |
| Form label | `.label` | Roboto 500 13px mute, `mb-1.5` |
| Row title / name | `font-display font-semibold text-[15px] text-jh-ink` | Poppins 600 15px ink |
| Field value / member's answer | `.field` text · `text-[15px] text-jh-ink` | Roboto 400 15px ink |
| Body in a list / description | `text-sm text-jh-body` or `text-jh-mute` | 14px / 1.5 |
| Summary line, ask, help | `text-sm text-jh-mute` | 14px mute |
| Hint, footnote, legend | `text-xs text-jh-mute` | 12px mute — the size floor |
| Count, rank, fraction | `font-mono text-xs text-jh-mute` (+ `tabular-nums`) | mono 12px mute |
| Nav row / segment / sheet action | `font-display font-semibold text-sm` | Poppins 600 14px |
| Bottom tab label | `text-[11px] font-display font-semibold` | the one 11px, by decision (`docs/UX_JOBHACKING.md §9`) |
| Button | `.btn` | Poppins 600 15px, `leading-none`; `.btn-sm` 14px |
| The question (scripted step) | `font-semibold text-jh-ink text-base` (`text-lg` wide) | the one bold thing on the panel |
| Coach transcript | `prose-sm` docked → `text-base leading-[1.75]` + `prose` wide | |
| Goal / True North statement | `.goal-statement` | Poppins 600 **19px** mobile / **23px** desktop, 1.5, `white/92`, `-0.005em` |
| Share-document lead | `font-display text-xl font-semibold leading-relaxed` | |

Measure: prose at `max-w-prose` (~65ch); the coach's wide column `max-w-2xl` (672px ≈ 70ch at 16px); a step's question `max-w-[36ch]` docked.

---

## 4. Space, shape, depth, motion

### 4.1 Spacing scale

`--space-1…9` = 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96. The portal's working set is **4 / 8 / 12 / 16 / 24 / 32**:

| Where | Value |
|---|---|
| Between page header · lead · body | `space-y-6` (24) |
| Between list sections on a page | `space-y-8` (32) |
| Inside a section (heading → rows) | `space-y-3` (12) |
| Inside a form | `space-y-4` (16); fields 8 apart |
| Row padding | `px-4 py-3` (card rows) · `py-2` (hairline lists, with `min-h-[44px]`) |
| Card padding | `p-4` (identity, settings) · `p-5` (the section card) · `p-5 md:p-7` (files panel) |
| Rail ↔ content | `gap-8` (32) |
| Sidebar groups | 16 between groups (`space-y-4`), 4 within (`space-y-1`) |
| Sheet body | `px-6 py-5`; header `px-6 pb-4 pt-4 sm:pt-5` |
| Coach transcript turns | `space-y-6` (24) |
| Shell content | `px-5 py-6` mobile · `px-12 py-11` desktop |

`6px` and `10px` (`gap-1.5`, `py-2.5`) are off-scale leftovers — fix when touched, don't add.

### 4.2 Radii

| Token | Px | Used for |
|---|---|---|
| `rounded-xs` | 4 | Segmented's active pill (inside an 8px track with 4px padding), checkboxes, `mark` |
| `rounded-sm` | 8 | **Buttons, fields, icon-btn, nav rows, rail rows, bordered sub-boxes, the confirm strip** |
| `rounded-md` | 12 | **`.card`**, the member's block in the coach |
| `rounded-lg` | 16 | Sheet (`sm:rounded-lg`, `rounded-t-lg` as a bottom sheet), preview frames |
| `rounded-xl` | 24 | The True North / goal statement card |
| `rounded-pill` | 999 | Pills, badges, progress bar, drag handle |

Rule: a 12px card holds 8px rows / fields / buttons (12 − 4 padding ≥ 8). Never 6 or 10.

### 4.3 Shadows

| Token | Value | Where |
|---|---|---|
| `shadow-jh-1` | `0 1px 2px rgba(25,28,39,.06)` | `.card` at rest |
| `shadow-jh-2` | `0 4px 12px rgba(25,28,39,.08)` | (brand mid step; little used in the portal) |
| `shadow-jh-3` | `0 10px 24px rgba(25,28,39,.10)` | Sheets and the docked coach panel; card hover on the Compass carousel |

The sidebar, the rail, the bottom bar, the share document and the wide coach panel are **flat** (`sm:shadow-none` when a surface fills the viewport).

### 4.4 Motion

- Colour transitions only: `transition-colors duration-200 ease-out`. **No transform on hover.**
- Sheet mount: `animate-sheet-in` — 180ms ease-out, opacity 0→1 + 16px rise, `motion-safe:` only.
- Live-write flash: `.jh-flash` — 600ms, through `jh-mist` at 25 % and back, once; none under `prefers-reduced-motion`.
- Progress bar width: `transition-[width]`.
- Loading: `animate-pulse` on a mute "Loading…" line or a 6px dot ("Thinking…").
- No motion on a layout change (dock ↔ wide, step → block). *A layout that moves itself is the one thing a member cannot predict.*

Brand easing tokens exist (`--ease-out: cubic-bezier(.2,.7,.2,1)`, `--dur-1/2/3` = 120 / 200 / 320ms); the app's Tailwind `ease-out` + 200ms is the one in use.

### 4.5 Focus

Global, never removed: `:focus-visible { outline: 2px solid rgba(225,33,32,.4); outline-offset: 2px; }`. Fields add `focus:border-jh-red focus:ring-2 focus:ring-jh-red/15`.

---

## 5. Core classes (`app/globals.css @layer components`)

### 5.1 Buttons — one system

```
.btn            inline-flex · gap-2 · Poppins 600 15px leading-none · rounded-sm · px-4 py-3 ·
                border border-transparent · transition-colors 200 · disabled:opacity-60
.btn-sm         px-3 py-2 text-sm                         — toolbars, inline rows, prev/next
.btn-primary    bg-jh-red text-white hover:bg-jh-red-hover — the ONE per screen
.btn-secondary  bg-white text-jh-ink border-jh-ink hover:bg-jh-ink hover:text-white
.btn-ghost      bg-transparent text-jh-red hover:text-jh-red-hover px-2 — sheet "danger" link-button
.link           Poppins 600 jh-red, underline on hover, underline-offset-2 — inline actions ("Change ›", "View ›")
```

Full-size `.btn-primary` is the page's one action (Upload profile, Save). `btn-secondary btn-sm` is the recipe for Edit story bank · Edit watchlist · Add a company · Upload …, usually with a 16px Lucide icon leading. A step's Continue is `btn-primary h-11`. `.cbtn-*` are legacy aliases — don't write new ones.

Quiet text buttons (Back · I don't know yet · Skip for now): `text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline` — never red, never a border.

### 5.2 Icon buttons

```
.icon-btn        inline-grid h-10 w-10 place-items-center rounded-sm text-jh-mute
                 hover:bg-jh-mist hover:text-jh-ink · disabled:opacity-40
.icon-btn-tight  -m-2   — keeps the bare-icon footprint so rows don't grow
.icon-btn-danger hover:text-jh-red
```

Always `aria-label`, often `title`. Glyph 16px in rows (`h-4 w-4`), 20px in headers (`h-5 w-5`). A non-interactive slot that must align with one (e.g. "No careers page yet") is a `span.inline-grid h-10 w-10 place-items-center text-jh-mute` with `sr-only` text.

### 5.3 Surfaces

```
.card   bg-white border border-jh-line rounded-md shadow-jh-1
```

One card per section body (`card p-5`); the mobile overview is one card of rows (`card divide-y divide-jh-line`); identity is `card p-4`. Hairline lists inside a card use `divide-y divide-jh-line border-t border-jh-line` — no inner card.

Tinted read-only text (a file fact, a quoted block): `rounded-sm border border-jh-line bg-jh-mist/40 p-3 text-sm text-jh-body`.

### 5.4 Forms

```
.field   w-full rounded-sm border border-jh-line bg-white px-4 py-3 · Roboto 15px/1.4 ink ·
         placeholder:text-jh-mute · hover:border-jh-line-2 · focus:border-jh-red ring-2 ring-jh-red/15
.label   block Roboto 500 13px jh-mute mb-1.5
```

- Single-line in a step: `field h-11 py-0`. Textareas: `field resize-none text-[15px]`, `rows={3}`.
- Native `select.field` gets the mute chevron (SVG background, `padding-right: 36px`).
- `input[type=date].field` is normalised to the same height on iOS.
- Help under a field: `mt-1 text-xs text-jh-mute`; a problem: `mt-1 text-sm text-jh-red` with `role="alert"` and `aria-invalid`.
- Counter against a limit: `font-mono text-xs` mute, red only when over.
- Checkbox lists: rows `min-h-[44px] py-2` under `divide-y border-y border-jh-line`, `input.h-4.w-4.accent-jh-ink`, a `legend.label`.
- Comma-separated inputs keep the typed text as local state (`KeywordArea`) — never control the textarea from the parsed list.
- A single-field section uses the `h2` as its label; don't repeat the word in a `.label`.

### 5.5 Pills

```
.pill          inline-flex gap-1.5 rounded-pill px-3 py-1 text-xs font-semibold
.pill-visible  bg-jh-mist text-jh-ink      — a fact (keyword, skill, visible market)
.pill-neutral  bg-jh-mist text-jh-mute     — a qualifier (company type, outlook, secondary skills)
.pill-hidden   bg-jh-blue-grey text-rb-violet — the hidden job market; no warning colour
```

Pills are read-only labels. An interactive chip is a `btn-secondary btn-sm` with a 40px min height, never a pill.

### 5.6 Headings and labels

- `.eyebrow` — the page eyebrow (*JobHacking*), mute. On the dark statement card it is `eyebrow text-jh-mute-2`.
- `.section-label` — group headings in the sidebar and rail, list headings (`h3.section-label` + a `font-mono text-xs font-normal normal-case tracking-normal text-jh-mute` count), the coach's Part line, sheet eyebrows, the "You" tag on a member block.

---

## 6. Icons

Lucide, `strokeWidth={1.5}` (state glyphs `2`), `aria-hidden` beside text.

| Context | Size |
|---|---|
| Sidebar rows, bottom tabs, sheet header buttons, section `h2` | 20px (`h-5 w-5`) |
| Rail rows, overview rows, list rows, icon-btn glyph, button-leading icon | 16px (`h-4 w-4`) |
| Inline in a sentence (`Upload it`, paperclip) | 14px (`h-3.5 w-3.5`) |
| Decorative watermark (statement card) | 240px at `white/5`, stroke 1 |

**Page icons** (`JH_PAGE_ICONS`): Narrative `UserRound` · True North `Navigation` · Target companies `Building2` · Artefacts `Archive` · Agents `Bot` · Story Bank `BookOpen` · Master CV `FileText` · LinkedIn `Linkedin`.

**Section icons** (`JH_SECTION_ICONS`): Contact `Contact` · Core competencies `Layers` · Headline `Quote` · Bridge story `Sparkles` · Industry `Factory` · Roles `Target` · Seniority `Navigation` · Salary `Wallet` · Location `MapPin` · Work rights `ShieldCheck` · Company type `Store` · Boundaries `ShieldBan` · Top 3 `Trophy` · Top 10 `Medal` · Top 40 `ListOrdered` · Watchlist `Building2` · Portfolio `Globe` · Portal accounts `KeyRound` · Notes `StickyNote`.

One page, one glyph — the menu row, the hub row and the section heading show the same icon.

Actions: `FileUp` upload · `Download` export · `Pencil` edit · `Plus` add · `X` remove/close · `ArrowLeft` back · `ChevronRight` row affordance (`text-jh-mute-2`, decorative) · `ExternalLink` opens elsewhere · `Link2Off` no link · `Check` saved/done · `Maximize2` / `Minimize2` panel size · `Lock` privacy line.

---

## 7. Layout and shell

### 7.1 Measures

| | |
|---|---|
| Content column | `mx-auto max-w-[1200px]`, `px-5 py-6` mobile, `px-12 py-11` desktop (`AppShell`) |
| Desktop sidebar | 232px, `bg-white border-r border-jh-line p-4`; wordmark block `mb-8 px-2 pt-1`; account group `mt-auto pt-4 border-t` |
| Mobile header | 56px, `bg-white border-b border-jh-line`, 44px icon targets for Settings / Sign out |
| Mobile tab bar | 58px + safe-area, `bg-white border-t`, four tabs — icon over an 11px label, active `text-jh-red` |
| Section rail | 232px, `md:sticky md:top-11`, `space-y-5`, progress under a `border-t pt-4` |
| Section content | `minmax(0,1fr)`; rail-less artefact pages keep `md:max-w-[840px]` (1104 − 232 − 32) |
| Coach panel docked | 440px right dock (`sm:w-[440px]`, `border-l`, `shadow-jh-3`) |
| Coach panel wide | the viewport; `lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8`, transcript `max-w-2xl` centred |
| Share document | `max-w-prose px-6 py-12 md:py-16 space-y-12` on paper |

Breakpoints as Tailwind: `sm` 640 · `md` 768 · `lg` 1024. The rail/drill-in switch is `md`; the coach rail appears at `lg`.

### 7.2 Navigation rows — one recipe

```
flex items-center gap-3 rounded-sm px-3 min-h-[44px] font-display font-semibold text-sm transition-colors 200
active:  bg-jh-red-soft text-jh-red          (shell sidebar; the rail currently shares it — see §2.2)
rest:    text-jh-mute hover:bg-jh-mist hover:text-jh-ink
```

Groups are a `.section-label px-3 pb-1` heading over rows — text, never a link. The JobHacking sidebar is two groups: **JobHacker Compass** (Narrative · True North · Target companies) and **Artefacts** (Story Bank · Master CV · **LN**), then Settings · Sign out. `aria-current="page"` on the lit row.

### 7.3 Page header (`PageHeader`)

`header.flex.flex-col.gap-3 sm:flex-row sm:items-start sm:justify-between` → `.eyebrow` → `h1.mt-1` → `p.mt-2.text-sm.text-jh-mute` intro, with an actions slot (`flex flex-wrap gap-2`) that drops under the text below `sm`. The portal's eyebrow is *JobHacking*. Share is one `btn` in this slot, with a status line under the header while the link is on.

### 7.4 The sectioned page (`SectionsPage`)

```
PageHeader (eyebrow · title · intro · actions)
[lead — the True North statement card, True North only]
md:grid-cols-[232px_minmax(0,1fr)] gap-8
  aside (rail)                    │ section
    ‹ Parent row (optional)       │   ‹ Title (mobile back row, 44px)
    SectionList variant=rail      │   header: .section-label eyebrow · h2.text-lg + icon · ask (max-w-prose text-sm mute) · [coachLink] │ mono count
    ─── progress: "n of N sections" · mono % · 4px ink bar on mist (rounded-pill)
                                  │   .card p-5  → the panel (one editor, its own Save)
                                  │   mobile prev / next: btn-secondary btn-sm
```

- **Desktop**: rail + content; the first section is open.
- **Mobile**: an overview — identity card, actions (`[&>button]:flex-1`), the `SectionList` card of rows (state glyph · 15px label · mono count · 14px mute summary · chevron) — then drill-in with a back row.
- Empty section: *Fill this in with your coach ›* as `.link text-sm` (44px target on mobile).
- A coach write lights the row: `.jh-flash` for 600ms.
- The progress fill is **ink** — information, not a call to action.

### 7.5 The hub row (Settings hub · Artefacts hub)

`grid min-h-[44px] grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 py-3` in a card: state glyph · label (15/600 ink) + what it holds (14 mute) · count (mono) · chevron. Same grammar as the overview rows.

---

## 8. Row grammar — the portal's one list

Every list on the portal (Top 3 / 10 / 40, Watchlist, proof points, stories, LinkedIn roles, challenges, hub rows) reads as **rows under a hairline**, never a table, never cards for one list and rows for another.

```
section.space-y-3
  h3.section-label  Name  <span mono 12 normal-case>count</span>
  [dl.grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm  — facet line: dt mute · dd jh-body]
  ol.divide-y.divide-jh-line.border-t.border-jh-line
    li.grid.min-h-[44px].grid-cols-[2rem_minmax(0,1fr)_auto].items-start.gap-3.py-2
      rank    font-mono text-xs tabular-nums text-jh-mute, right-aligned
      body    p.truncate font-display 15/600 ink  · p.truncate text-sm mute (industry · signal · mono scores)
      trail   .pill-neutral (sm+) · .icon-btn ExternalLink (careers page) | Link2Off slot · .icon-btn X (Remove)
```

- A list without ranks drops the first column: `grid-cols-[minmax(0,1fr)_auto]`.
- A nested list (a story's snapshots, an industry's sub-sectors): `ul.mt-2.border-l.border-jh-line.pl-4`, rows `py-2 text-sm`.
- Tags inline after a name: `font-body text-sm font-normal text-jh-mute` joined with ` · `.
- Keywords / skills: `ul.flex.flex-wrap.gap-2` of `.pill-visible` (or `.pill-neutral` for the secondary ones; the pinned top three carry a mono index).
- Legend / footnote under the list: `text-xs text-jh-mute`.
- Saved confirmation: `p[role=status].flex.gap-2.text-sm.text-rb-green-dark` with `Check`.
- Edit behind one button: `btn-secondary btn-sm` with `Pencil` at the top-right of the panel; the editor opens in place or in a `Sheet`.

### 8.1 Empty state

```
div.mx-auto.max-w-md.py-6.text-center
  p.font-display.font-semibold.text-jh-ink      "No Top 40 yet"
  p.mt-1.text-sm.text-jh-mute                   one or two sentences, what fills it and how
  .mt-4  btn-primary btn-sm (the one action) | btn-secondary btn-sm with FileUp / Plus
```

### 8.2 Read-only facts beside a field (`FileFacts`)

`section.border-t.border-jh-line.pt-4.space-y-3` → `h3.section-label` → a tinted text block, pill groups under `.label` + mono count, or a `dl.grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm` (dt mute · dd jh-body, with a tight `.icon-btn` ExternalLink for a source). Never editable, never its own page.

---

## 9. The statement card (True North / goal)

```
section.relative.overflow-hidden.rounded-xl.bg-jh-ink.text-white.px-6.py-6 md:px-8 md:py-7
  Navigation glyph  absolute -right-14, 240px, stroke 1, text-white/5
  span.eyebrow.text-jh-mute-2            "TRUE NORTH"
  p.goal-statement.mt-3                  one sentence from lib/goal.ts; each blank is a Link:
     italic underline-offset-4 decoration-white/30 hover:underline · filled text-white · empty text-white/55
```

The only element on the portal that uses all three levers (dark, large, bold). One sentence, one template — never write a second.

---

## 10. Sheet (`components/tracker/Sheet.tsx`)

The one modal. Three docks:

| Dock | Below `sm` | `sm+` |
|---|---|---|
| default (`size` sm / md / lg) | bottom sheet: `rounded-t-lg`, `max-h-[92dvh]`, drag handle (`h-1 w-9 rounded-pill bg-jh-line-2`), backdrop `bg-jh-ink/60` | centred dialog, `sm:rounded-lg`, `shadow-jh-3`, `sm:p-4` gutter |
| `right` (coach docked) | same bottom sheet | 440px right lane, full height, `border-l border-jh-line`, no backdrop — the page beside it stays live and scrollable |
| `wide` (coach expanded) | same | the viewport, `sm:bg-white`, no radius, no shadow; body scroll locked |

Anatomy: `header` (`border-b`, optional back `.icon-btn`, `.section-label` eyebrow, `h3.text-lg`, `text-sm mute` description, `headerActions`, × `.icon-btn`) → body `px-6 py-5 overflow-y-auto` → optional `footer` (`border-t bg-white px-6 pt-4 pb-[max(1rem,safe-area)]`).

Footer actions: `flex-col-reverse gap-2 sm:flex-row` — danger as `.btn-ghost text-jh-red sm:mr-auto`, secondary as a ghost in ink, primary `.btn-primary` right. The destructive confirm is an inline strip: `role=alertdialog rounded-sm bg-jh-red-soft p-4` with `btn-secondary btn-sm` cancel and a red `btn btn-sm` confirm.

Behaviour: `aria-modal`, focus moved in / trapped / returned, first field focused on open and on `viewKey` change, Esc closes (for the coach: wide → docked → closed, one step per press).

---

## 11. Segmented (`components/shell/Segmented.tsx`)

`role=group` · `rounded-sm bg-jh-mist p-1` track · segments `min-h-[36px] rounded-xs px-3 py-1.5 font-display text-sm font-semibold` · active `bg-white text-jh-ink`, rest `text-jh-mute hover:text-jh-ink` · `aria-pressed` · optional 16px icon · optional badge (`rounded-pill text-[11px] leading-[18px]`, `bg-jh-line text-jh-mute`, or `bg-jh-red text-white` for the one alert tone). `fill` stretches segments equally. On a sectioned page the rail is the sub-menu — don't add a Segmented beside it.

---

## 12. The coach panel

One conversation, two sizes (§10's `right` and `wide` docks). Header: eyebrow *COACH n OF 6 · page*, `h3` title, ⤢/⤡ `.icon-btn` (`aria-pressed`, hidden below `sm`), ×.

| Piece | Recipe |
|---|---|
| Part line | `.section-label mb-4` + `font-mono normal-case tracking-normal` position (`n / total`) |
| Member's block | `rounded-md bg-jh-mist px-4 py-3`; `.section-label mb-1` "You"; text 15/400 ink, `whitespace-pre-wrap`; an attachment line with a 14px `Paperclip` |
| Coach turn | `space-y-2`, Markdown at `prose-sm` docked / `prose` + `text-base leading-[1.75]` wide |
| Write line | `p[role=status] flex gap-2 text-sm text-jh-ink` · `Check` in `rb-green-dark` · *Updated X* · `.link text-sm` *View ›* · *Change ›* |
| Thinking | 6px `rounded-full bg-jh-mute animate-pulse` dot + "Thinking…" `text-sm mute` |
| Error / quota / failed search | `text-sm text-jh-red role=alert` / `text-sm text-jh-mute role=status` |
| Step slot (footer) | aside `text-sm mute` → question `font-semibold ink text-base` (`text-lg` wide) → help `max-w-prose text-sm mute` → fields (`.label` + `.field h-11`) → action row: quiet *‹ Back* · *I don't know yet* left, `btn-primary h-11` **Continue** right |
| Composer | Send is the one red; `tone="secondary"` while a matrix waits |
| Score deck / Bucket deck / Playoff | one card a row; radio groups of five with the anchor under each; ranked rows above; wide matrix `grid-cols-[minmax(0,1fr)_repeat(4,minmax(0,7rem))_3.5rem]` with a sticky header |
| Rail (wide, `lg+`) | `CoachRail` = `SectionList` rows under the two menu headings, `.section-label` "Your coach" + progress line |

Red on the panel: Continue / Send, a validation line, an error. Nothing else. No box but the member's block; the step is not a card.

---

## 13. The share document (`/share/<token>`)

A document, not an app: `main.share-doc.max-w-prose` on paper, left-aligned, no card, no shell, no buttons, no red, no glyphs, no counts, `noindex`.

- Chrome line: 24px `logo-hand.png` + `font-display font-semibold` wordmark, `text-sm mute` (`.share-chrome`, hidden in print).
- `h1` (30/36) → author line `text-sm mute` ("Name · shared 7 Nov 2026") → optional lead (`font-display text-xl font-semibold leading-relaxed`) → `h2.text-xl` per section, `space-y-12` between, `space-y-6` within.
- Blocks: paragraph `leading-relaxed text-jh-body whitespace-pre-wrap`; bullets `list-disc pl-5 space-y-1`; `dl` label·value (`.label`, dt mute, dd jh-body); entries as the row grammar flattened (`py-3`, mono index, 15/600 name, mute tags, mute meta, `text-sm` body, nested children under `border-l pl-4`); the CV as `prose prose-sm` with display headings.
- Links are the data's own: `underline decoration-jh-line-2 underline-offset-2 hover:decoration-jh-ink`, ink.
- Footer: `border-t pt-6 text-xs mute`. `@media print` drops chrome and footer, keeps a section on one page.

---

## 14. Accessibility checklist

- Every interactive target ≥ 44px (`min-h-[44px]`, `.icon-btn` 40 + margins).
- Icon-only control → `aria-label`; decorative icon → `aria-hidden`; a state glyph is followed by `sr-only` text.
- Nav rows `aria-current="page"`; toggles `aria-pressed`; lists of sections `nav[aria-label]`; sections `aria-labelledby`.
- Sheets: `role=dialog aria-modal aria-labelledby aria-describedby`, focus trap, Esc.
- Live regions: saves `role=status`, transcript `aria-live=polite`, errors `role=alert`; pick counters `aria-live=polite`.
- Progress: `role=progressbar` with `aria-valuenow/min/max` and a label.
- Contrast floor 4.5 : 1 for text under 18px (see §2.3); focus ring never removed; `prefers-reduced-motion` honoured on the one animation that matters.

---

## 15. Do / don't

| Do | Don't |
|---|---|
| Reuse `.btn-*`, `.field`, `.label`, `.card`, `.icon-btn`, `.section-label`, `.pill-*` | Inline-style a button, a label or a colour; copy a token into a local object |
| One red button per screen; red-soft only under the active nav row | Red eyebrows, red counts, red progress, red on "found" or "suggested" |
| Rows under hairlines, the same grammar on every list | A table on one list and cards on another |
| `jh-mute` for the smallest readable text (12px floor) | `jh-mute-2` on anything a member reads; 11px except the bottom tabs |
| Radii 4 / 8 / 12 / 16 / 24; nested ≤ outer − padding | `rounded-[10px]`, `rounded-[6px]`, `rounded-2xl` |
| Lucide 1.5 stroke, one glyph per page/section | Emoji as UI glyphs; two icons for one page |
| `Sheet` for every modal; `Segmented` for every toggle | A second modal, a second tab system, a coach page / route |
| `.label` recedes above a 15px ink value | A Poppins 600 ink label as heavy as its value |
| Colour transitions at 200ms | Transforms on hover, motion on layout changes |
| The member-facing word: *Job Search*, *profile*, *LN* in the menu | *CareerOps*, *maleta*, agent names on a portal that has none |

---

## 16. Where it lives

| | |
|---|---|
| `design-system/colors_and_type.css` | Brand tokens, full @font-face set, marketing type scale |
| `design-system/fonts/`, `design-system/assets/` | Poppins · Roboto TTFs; logo, hero, seven topic dividers |
| `tailwind.config.ts` | `jh-*` / `rb-*` colours, `font-display` / `font-body`, radii, shadows, `sheet-in` |
| `app/globals.css` | @font-face subset, `:root` tokens, element defaults, `.btn-*` `.icon-btn` `.link` `.card` `.field` `.label` `.eyebrow` `.section-label` `.pill-*`, focus ring, `.goal-statement`, select chevron, `.share-doc` print, `.jh-flash` |
| `components/shell/PageHeader.tsx` · `Segmented.tsx` · `DesktopChrome.tsx` · `MobileChrome.tsx` | Header, toggle, sidebar, mobile header + tab bar |
| `components/profile/SectionsPage.tsx` · `SectionList.tsx` · `Identity.tsx` | The sectioned page, rail / overview rows, identity block |
| `components/tracker/Sheet.tsx` | The one modal (default · right · wide) |
| `components/jobhacking/CompanyRow.tsx` · `CompanyListPanel.tsx` · `StoryBankPanel.tsx` · `LinkedinProfilePanel.tsx` · `FileFacts.tsx` · `ArtefactsHub.tsx` · `TrueNorthStatement.tsx` · `pageIcons.ts` | The row grammar, the statement card, the icon maps |
| `components/coach/CoachPanel.tsx` · `Transcript.tsx` · `StepSlot.tsx` · `CoachRail.tsx` · `ScoreMatrix.tsx` · `BucketDeck.tsx` · `Playoff.tsx` | The coach panel |
| `components/share/SharedDocument.tsx` | The read-only document |
| `docs/UX_AUDIT_COMPASS_TABS.md §0` · `docs/UX_AUDIT_JOBHACKING.md` · `docs/UX_PROFILE.md §3` · `docs/UX_JOBHACKING.md` · `docs/UX_SHARE.md` · `docs/UX_COACH_AGENTIC.md §11` · `docs/UX_SCRIPTED_COACH.md §2` | The decisions behind each recipe |
