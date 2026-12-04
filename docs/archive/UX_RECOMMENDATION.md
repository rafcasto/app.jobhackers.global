# JobHackers web — UX recommendation

The experience recommendation for the career-ops web portal, written before any UI, against the `top-design` rubric and the JobHacking design system (`DESIGN_SYSTEM_JOBHACKING.md`). When the two disagree the design system wins: this is a working tool a member opens every day, not a brand site. Where the rubric asks for spectacle, this document names the one place spectacle is spent and keeps the rest quiet.

Inputs: the career-ops repo (`templates/states.yml`, `followup-cadence.mjs`, `funnel-velocity.mjs`, `templates/benchmarks.yml`, `modes/contacto.md`, `modes/reply-watch.md`, `analyze-patterns.mjs`), Laurent's funnel metric definitions (3 Dec 2026), and Tiago's 740-listing dataset.

---

## 1. Concept

```
BRAND ESSENCE     Signal.   (the manifesto: "Apply better to fewer. Signal over volume.")
VISUAL TENSION    paper + one red  ·  dense rows vs one large statement  ·  the member's words (ink card) vs the machine's numbers (mono)
SIGNATURE MOMENT  the Funnel — seven stages, the member's count beside the market's, read top to bottom in one glance
TECHNICAL AMBITION live-write: the coach writes into the page while you talk, the row flashes once; Haiku streams, nothing waits
```

The product's promise is selectivity. Every screen should make the member feel *fewer, better*: short lists, one action, the number that matters large and everything else receding.

## 2. Information architecture

One shell, one sidebar, three groups and a home:

```
Today                              ← home: what is due, nothing else
JOBHACKER COMPASS   Narrative · True North · Target companies
ARTEFACTS           Story Bank · Master CV · LN
PIPELINE            Messaging · Tracker · Dashboard
Settings · Sign out
```

- **Compass and Artefacts** are the sectioned pages the design system already specifies (rail + content, coach dock). Nothing new to invent; the row grammar and the statement card carry them.
- **Pipeline** is the new ground. Three pages, one data model (`applications`, `contacts`, `touches`, `status_events`), one vocabulary.
- **Today** replaces a generic dashboard-as-landing. A member who opens the app should see three short lists — *Due today* (follow-ups whose cadence has elapsed), *Replies to classify*, *Best-fit, not yet applied* (score ≥ 4.0, no application) — and nothing else. Empty is a good state here: "Nothing due. Go live your life." in the house voice.

Mobile: four tabs — Today · Compass · Pipeline · Artefacts. Settings in the header.

## 3. The seven stages

career-ops ships eleven canonical states. Laurent asks for seven stages. They reconcile without inventing anything:

| Stage | career-ops state(s) | Funnel role |
|---|---|---|
| 1 Discovered | (scan history / pipeline inbox) | denominator of *% Best-fit* |
| 2 Evaluated | `evaluated` (+ `speculative`) | score ≥ 4.0 = best-fit |
| 3 Applied | `applied` | denominator of *% Interviewed*, *% Offered* |
| 4 Responded | `responded` | *% Human replied* |
| 5 Interview | `assessment`, `interview` | — |
| 6 Offer | `offer` | — |
| 7 Hired | `hired` | the end |

Side exits — `rejected`, `discarded`, `skip` — are **not stages**. They are shown as a grey hairline strip under the funnel ("left the funnel: 212 rejected · 40 discarded · 318 skipped") so the member sees them without the funnel looking like ten columns. SKIP rows never enter the funnel (career-ops rule), so *Discovered → Evaluated* is the only hop where SKIP counts, as what the filter removed.

## 4. Surface by surface

### 4.1 Tracker

**Not a kanban.** Seven columns collapse to one on a phone, turn every row into a card, and break the portal's one-list rule. Instead:

```
PageHeader   eyebrow JobHacking · h1 Tracker · intro · [Add application]
Stage strip  seven cells, one per stage: mono count over a section-label; the active filter is ink-on-mist (not red)
Segmented    All · Active · Waiting on them · Waiting on me    (fill)
List         rows under hairlines, grouped by stage when "All":
  score (mono, 1 decimal, ≥4.0 ink · <4.0 mute)  ·  Company — Role (15/600 ink) + industry · source (14 mute)
  ·  stage pill-neutral  ·  "12 d in stage" mono  ·  next action (14 mute, red only if overdue)  ·  chevron
Row sheet    the one Sheet: header = company + role · Segmented Timeline / Notes / Report
             status select (the eleven states, grouped: in flight / left the funnel) + date + note → appends a status_event
```

Why rows: a member scans forty rows in a second; a member cannot scan forty cards. Why grouped: the stage heading is the kanban column, vertically, free.

### 4.2 Messaging

Three questions the member actually has: *who is silent?*, *who wrote back?*, *who should I write to?*

```
Segmented    Due · Waiting · Replied · Contacts
Due          contacts whose cadence elapsed. Row: name · company · "silent 9 d · follow-up 1 of 2" · [Draft]  (the one red on the row set is none; Draft is btn-secondary btn-sm)
Waiting      sent, not yet due. Mono countdown "due in 3 d".
Replied      reply-watch classification as a pill-neutral (Interview · Responded · Need action · Rejected · Offer · Noise) + "Accept → tracker" as .link
Contacts     the phonebook (contacts.tsv shape): name · company · type pill · tracker#
Composer     a Sheet, right dock: persona (recruiter / hiring manager / peer / interviewer / referral), the drafted ≤300-char message with a mono counter, [Copy] [Mark sent]. Never a Send button — career-ops does not send, and the portal honours that.
```

Alarms: derived, never stored as a separate todo. `due = last_touch + cadence(stage, touch_n)` with the defaults `applied 7/7 (max 2) · responded 1/3 · interview thank-you 1`. A member changes the cadence in Settings; every due date recomputes. Displayed as *silent N days*, which is the member's felt experience, with the due date as the secondary line.

### 4.3 Dashboard

Three sections, Laurent's three questions, in his order.

**Conversion — how selective am I?** Five rates as stat rows, not tiles: the label recedes, the value leads (Poppins 600 30px ink), the benchmark range beside it in mono mute ("market 2–13 %"), and the calibration word (*above · within · below*) in ink or `rb-green-dark` — red only for *below* on a rate where below is bad.

| Rate | Formula (Laurent, 3 Dec) |
|---|---|
| % Best-fit | evaluated with score > 4.0 ÷ discovered |
| % Best-fit applied | tailored applications ÷ best-fit |
| % Human replied | *outreach messages sent ÷ best-fit* (as written; see note) |
| % Interviewed | interviews scheduled ÷ applications |
| % Offered | offers ÷ applications |

Note: Laurent's *% Human replied* is written as *sent ÷ best-fit*, which is an effort ratio, not a reply ratio. The portal shows it with his label and formula, and the Messaging page's *Replied* count sits one line below as *replies ÷ sent* so both readings are present. Flag for his confirmation.

**Velocity — how long does it take?** Three lead times as rows: *to first response* (own median · p75 · "n still waiting, excluded" · market 5–14 d), *to first interview* (own; benchmark TBD), *interview → offer* (own · market 20–28 d, 2019 source, labelled directional). Medians exclude right-censored rows exactly as `funnel-velocity.mjs` does; the exclusion is printed, never hidden.

**Defects — what keeps repeating?** The reject-pattern table as horizontal bars (ink fill on mist track, mono percentage), one row per pattern with its *what it looks like* line in mute. The five patterns from Tiago's data are the seed vocabulary: off-archetype · under/over-levelled · comp below market · red flags in the JD · soft mismatch. The member's own distribution replaces the seed as rejections accrue; until then the seed is shown labelled "community benchmark".

**The signature moment.** Above the three sections sits the funnel itself: seven rows, one per stage, the member's count in Poppins 600 at 36px, a mist bar proportional to the count, and the hop rate between rows in mono. Read top to bottom it is the whole search in one glance — *740 → 211 → 68 → 23 → 12 → 1 → 1*. On first load the counts settle in from zero over 600 ms, expo-out, staggered 60 ms per row; under `prefers-reduced-motion` they are simply there. This is the one place motion is spent.

### 4.4 Coach (Haiku)

The 440 px right dock from the design system, unchanged. One conversation, streaming, with the live-write line (*Updated True North › View*) when it writes to a section. Haiku keeps the per-turn cost in the sub-cent range; the system prompt per page is the member's own compass data, nothing more. The coach never changes a tracker status or sends a message — it drafts, the member confirms (the `reply-watch` rule).

## 5. Motion, colour, type — what the rubric asks and what we do

| Rubric | Recommendation |
|---|---|
| 10:1 type contrast | Yes, in two places only: the True North statement (23 px / 12 px eyebrow) and the funnel counts (36 px / 12 px mono). Everywhere else the scale is the system's 12–18. |
| Custom easing, choreographed load | Funnel count-settle (600 ms, `cubic-bezier(0.16,1,0.3,1)`, 60 ms stagger). Sheet-in (180 ms) as shipped. Nothing else moves. Hover is colour only, 200 ms — the system rule, kept. |
| Colour that feels owned | The red budget *is* the signature: one red per screen. Paper `#fafafa`, ink `#191c27`. The dashboard adds no colour — bars are ink on mist, green only for a met benchmark. |
| Typography "not Roboto" | Overruled by the design system: Poppins display, Roboto body are the brand. The craft goes into scale and measure instead of the typeface. |
| Signature moment | The funnel (4.3). |
| Micro-details | Branded `::selection` (red-soft), the existing focus ring, designed empty states per list (8.1), mono `tabular-nums` on every count, `text-wrap: balance` on h1 and the statement. No custom cursor. |

## 6. Score against the rubric (the design as recommended)

| Category | Weight | Score | Why |
|---|---|---|---|
| Typography | 25 % | 7 | Two 10:1 moments; disciplined roles; brand fonts, not foundry fonts |
| Composition | 25 % | 7 | Asymmetric rail + content, one statement card, generous paper; no grid breaks by design |
| Motion | 20 % | 6 | One choreographed moment, custom curve; otherwise deliberately still |
| Colour | 15 % | 8 | The red budget is an owned system; paper/ink/mist read as this product's |
| Details | 15 % | 8 | Every state designed: empty, loading, over-limit, censored medians named |
| **Total** | | **7.1 / 10** | Professional — strong type roles, intentional motion, clear point of view |

To reach 9 the portal would need a foundry display face, viewport-filling type and scroll choreography. It should not: those are the moves of a site you visit once, and this is a tool a member opens forty times a week. 7–8 with zero friction is the right target; the `refactoring-ui` pass after the build scores the execution against the system.

## 7. Build order

1. Shell, tokens, core classes, auth (Firebase), the coach dock.
2. Tracker (data model first — everything else reads from it).
3. Messaging (derives from tracker + contacts).
4. Dashboard (derives from both).
5. Compass and Artefacts pages on the sectioned-page recipe.
6. Today.
