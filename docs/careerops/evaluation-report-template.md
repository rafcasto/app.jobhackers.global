# career-ops evaluation report — template

The shape every evaluation report comes out in, copied verbatim from career-ops' `modes/oferta.md` → **Post-evaluation › 1. Save report .md › Report format** (`career-ops-hq/career-ops` @ `dab4bd1316106e77b7d53ead51f09d8fa3cb28de`, 2026-12-05 — the same commit vendored in `lib/modes/careerops/upstream.generated.ts`). This file is for reading; the `evaluate` mode gets the same text as part of its prompt, and `lib/pipeline/evaluation.ts` relies on the headings below (`## Verdict (lead)`, `## Machine Summary`) to splice in role clarity and keyword coverage after the stream.

A filled example is next to this file: [sample-report.md](sample-report.md). The same sample is vendored into the `evaluate` prompt as the exemplar the model matches (`SAMPLE_REPORT_MD`), and `reportDrift` in `lib/pipeline/evaluation.ts` checks a finished report against the headings below.

## Skeleton

```markdown
# Evaluation: {Company} — {Role}

**Date:** {YYYY-MM-DD}
**URL:**
**Official employer posting:** {confirmed direct employer or ATS URL; omit this line if unknown}
**Via:** {agency/recruiter firm, or — for direct applications}
**Archetype:** {detected}
<!-- When the role matches one of the user's targets, name it. When it matches
     none, this field is NOT left blank and NOT hedged — an empty field reads as
     the tool failing, and "possibly a hybrid of X and Y" is the coercion this
     is meant to prevent. Write one of:
       Not a target — closest default: {row from _shared.md's table}
       Not a target — no close match
     Naming the default row still helps the reader place the role; what it must
     not do is stand in for a target the user actually has. -->
**Score:** {X/5}
**Decision:** {Apply | Consider | Research first | Skip}
**Legitimacy:** {High Confidence | Proceed with Caution | Suspicious}
**Work Auth:** {✅ Sponsors | ➖ Not needed | ⚠️ Unstated | ⛔ No sponsorship}
**PDF:** {path or pending}
**GitHub evidence:** {the freshness check's `notice`, translated into `language.output`; this line only when it reported stale}

{the `## Verdict (lead)` sentence, copied verbatim}

---

## A) Role Summary
(full content of block A)

## B) Match with CV
(full content of block B)

## C) Level and Strategy
(full content of block C)

## D) Comp and Demand
(full content of block D)

## E) Customization Plan
(full content of block E)

## F) Interview Plan
(full content of block F)

## G) Posting Legitimacy
(full content of block G)

## Verdict (lead)
(the apply-or-not call in one sentence — restates `final_decision`, see the Verdict section above)

## Risk Summary
(one row per risk signal, fixed order — see the Risk Summary section above)

## Score Evidence
(five scoring dimensions, evidence status and source, unresolved questions, evidence-confidence tier, and verification priorities)

## H) Draft Application Answers (draft)
(only if score >= 4.5 — draft answers for the application form)

---

## Keywords extracted
(list of 15-20 keywords from the JD for ATS optimization)

## Keyword Coverage
(printed by the `keyword-match.mjs` command in step 1b — coverage %, present, missing)

## Job Description (archived verbatim)
(the posting's full text, pasted verbatim — see requirement below)

## Machine Summary
(YAML fence for downstream scripts — see requirement below)
```

## Rules that travel with the template

**Decision line (required):** `**Decision:**` is Machine Summary `final_decision`, and the line under the header fields is the `## Verdict (lead)` sentence copied word for word, so the answer is on screen when the file opens. Fill both in last, from the finished lead block; they add nothing of their own. Keep the label `Decision`, never `Verdict:`: the web app reads the first `VERDICT:` in a worker's output as its score line.

**Machine Summary (required):** every report ends with a `## Machine Summary` YAML fence, after `## Job Description (archived verbatim)`. Scripts find it by its heading, not its position, so it goes last, where it does not stand between the reader and Block A. Same schema, exact field names, and rules as the "Machine Summary" block in `batch/batch-prompt.md` (do not duplicate the schema here; that file is the source of truth). It includes `advertised_comp`: the JD's own salary figure **verbatim** (e.g. `"80-90k EUR"`), or `null` when the JD states nothing — never estimated, never replaced with researched market data. This key seeds the advertised salary observation read by `node salary-gap.mjs`. It also includes `risk_summary`: the Risk Summary block mirrored as a map (schema and enum values in `batch/batch-prompt.md`), and `requirement_importance`: Block B's table mirrored row by row, carrying each row's evidence tier, importance band and match (`[]` when the JD yields no usable requirement list). The `inferred` cap from Block B's gate holds in the YAML too — `importance` is never `critical` or `high` when `evidence: inferred`.

**Score Evidence and Positioning band:** after `## Risk Summary`, `## Score Evidence` carries one row per scoring dimension (`CV match`, `North Star alignment`, `Compensation`, `Cultural signals`, `Red flags`) with evidence status (`supported` / `partial` / `unknown`), source, and unresolved question; then `**Evidence confidence:** {High | Medium | Low} — {reason}` and up to three verification priorities; then one line `**Positioning band:** {challenge | target | safety_net | out_of_scope | unknown} - {evidence}`. Mirrored in the Machine Summary as `score_evidence`, `confidence_gaps`, `positioning_band`, `positioning_band_reason`, `positioning_band_evidence`.

**JD archival:** `## Job Description (archived verbatim)` holds the posting's full text as-is, never paraphrased, with the posting date as its first line (`Posted: {as shown}` or `Posted: not visible in source`). In the app this is done after the model by `lib/pipeline/evaluation.ts` → `finishReport`.

**Machine Summary schema:** `batch/batch-prompt.md` upstream is the source of truth (vendored as `MACHINE_SUMMARY_MD` in `upstream.generated.ts`); the sample report shows every field filled.
