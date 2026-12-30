"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, ExternalLink, MapPin, Sparkles } from "lucide-react";
import { runMode } from "@/lib/modes/client";
import { canon, makeAiStreamParser, type AiTraceChunk } from "@/lib/discover/careerops/web/explore-ai";
import { dedupLines, huntTail } from "@/lib/discover/careerops/web/ai-hunt.mjs";
import { SCORE_BATCH } from "@/lib/discover/candidates";
import { placeLine } from "@/lib/discover/localBoards";
import type { ScoreResult } from "@/app/api/discover/score/route";
import type { Workbook } from "@/lib/pipeline/types";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { AddingWord as Word } from "@/components/pipeline/Words";

type Offer = Extract<AiTraceChunk, { kind: "offer" }>["offer"];
type User = { getIdToken: () => Promise<string> };

const EXAMPLES = ["AI infra roles at climate startups, remote EU", "Forward-deployed engineer at Series A devtools, US-remote", "Head of Applied AI at healthtech, posted this week"] as const;
const STATUS_TEXT: Partial<Record<ScoreResult["status"], string>> = { inbox: "In your inbox", decide: "Under Needs review", closed: "Already closed", duplicate: "Already in your list", error: "Couldn't get a quick score — retry from Needs review" };

/** upstream ai-hunt-trace: coalesce the narration, strip markdown, re-split into sentences, keep the last six. */
function sentencesOf(trace: AiTraceChunk[]): string[] {
  const clean = trace.filter((c) => c.kind === "narration").map((c) => (c as { text: string }).text).join("").replace(/`/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  return clean.split(/(?<=[.!?…])\s+/).map((s) => s.replace(/^[>\-*\s]+/, "").replace(/\*\*/g, "").trim()).filter((s) => s.length > 2).slice(-6);
}

// career-ops' Explore › AI search (web ai-search-box.tsx, ai-hunt-view.tsx, ai-hunt-trace.tsx; /api/explore/ai): describe
// the role in your words, and the AI hunts the public web — upstream's modes/discover.md and its output contract,
// verbatim, through the `hunt` mode with web search. Its reasoning streams live; each candidate arrives as an
// <<offer:…>> line, read by upstream's own parser (explore-ai.ts, vendored), already-known postings dropped. Every
// candidate is unverified: Add sends it through the step every new role takes here (liveness, triage) — 3.5 or more
// lands in the inbox, the rest under Needs review. Nothing is added unless you add it. Costs tokens; the Scan is free.
// places: Targets › Location's countries and cities. While "only there" is on, the hunt is told to search there and
// skip roles restricted elsewhere — left to itself it reads the US-heavy open web. seed: Explore asking for a hunt
// (its "Hunt in …" button), opening the panel with that text.
export default function AiHunt({ user, workbook, today, known, places = [], seed }: { user: User | null; workbook: Workbook | null; today: string; known: { urls: string[]; companies: string[]; roles: string[] }; places?: string[]; seed?: { text: string; n: number } | null }) {
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState("");
  const [local, setLocal] = useState(true);
  const panel = useRef<HTMLElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // A new seed opens the panel with its text (set while rendering, React's pattern for state that follows a prop);
  // the scroll and focus wait for the panel to be drawn.
  const [seedSeen, setSeedSeen] = useState(seed?.n ?? 0);
  // An empty seed only opens the panel (Find jobs' "Hunt with AI" button), keeping what was typed.
  if (seed && seed.n !== seedSeen) { setSeedSeen(seed.n); setOpen(true); if (seed.text) { setIntent(seed.text); setLocal(true); } }
  useEffect(() => {
    if (!seed) return;
    panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }); field.current?.focus();
  }, [seed]);
  const placed = local && places.length > 0;
  const [trace, setTrace] = useState<AiTraceChunk[]>([]);
  const [hunting, setHunting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [malformed, setMalformed] = useState(0);
  const [added, setAdded] = useState<Record<string, ScoreResult["status"] | "adding">>({});
  const run = useRef(0);
  const knownUrls = useMemo(() => new Set(known.urls.map(canon).filter(Boolean)), [known.urls]);

  const offers = trace.filter((c): c is Extract<AiTraceChunk, { kind: "offer" }> => c.kind === "offer").map((c) => c.offer);
  const sentences = sentencesOf(trace);

  async function hunt() {
    const query = intent.trim();
    if (!user || !query || hunting) return;
    const mine = ++run.current;
    setHunting(true); setDone(false); setError(""); setTrace([]); setMalformed(0); setAdded({});
    const parser = makeAiStreamParser({ knownUrls });
    const take = (chunks: AiTraceChunk[]) => {
      if (mine !== run.current || !chunks.length) return;
      setMalformed((n) => n + chunks.filter((c) => c.kind === "malformed").length);
      setTrace((t) => [...t, ...chunks.filter((c) => c.kind !== "malformed")]);
    };
    try {
      const token = await user.getIdToken();
      const lines: string[] = dedupLines(known.companies, known.roles, knownUrls.size);
      await runMode({ token, mode: "hunt", messages: [{ role: "user", content: huntTail({ memory: "", lines, query: placed ? `${query}\n\n${placeLine(places)}` : query }).trim() }], context: workbook ?? {} }, (c) => take(parser.feed(c)));
      take(parser.flush());
      if (mine === run.current) setDone(true);
    } catch (e) {
      if (mine === run.current) setError(e instanceof Error ? e.message : "The hunt didn't finish.");
    } finally { if (mine === run.current) setHunting(false); }
  }

  async function add(list: Offer[]) {
    if (!user || !list.length) return;
    setAdded((a) => ({ ...a, ...Object.fromEntries(list.map((o) => [o.url, "adding" as const])) }));
    try {
      for (let i = 0; i < list.length; i += SCORE_BATCH) {
        const batch = list.slice(i, i + SCORE_BATCH);
        const token = await user.getIdToken();
        const roles = batch.map((o) => ({ url: o.url, company: o.company, role: o.title || `Role at ${o.company || "an unnamed company"}`, location: o.location, postedAt: null, source: "AI hunt" }));
        const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles, today, explicit: true }) });
        if (!res.ok) throw new Error((await res.text()) || `Quick score answered ${res.status}.`);
        const { results } = (await res.json()) as { results: ScoreResult[] };
        setAdded((a) => ({ ...a, ...Object.fromEntries(batch.map((o) => [o.url, results.find((r) => r.url === o.url)?.status ?? "error"])) }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add those roles.");
      setAdded((a) => Object.fromEntries(Object.entries(a).filter(([, s]) => s !== "adding")));
    }
  }
  const notAdded = offers.filter((o) => !added[o.url]);

  return (
    <section ref={panel} hidden={!open} className="card scroll-mt-6 p-4" aria-label="AI hunt">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="flex items-center gap-1.5 font-display text-ui font-semibold text-jh-ink"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="adding.hunt.search-the-web-with-ai" /></span><span className="block text-sm text-jh-mute"><Word k="adding.hunt.describe-the-role-in-your-own" /></span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <div className="rounded-sm border border-jh-line p-3 transition-colors duration-200 ease-out hover:border-jh-line-2 focus-within:border-jh-red focus-within:ring-2 focus-within:ring-jh-red/15">
            <textarea ref={field} rows={2} value={intent} onChange={(e) => setIntent(e.target.value)} aria-label="Describe the role"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void hunt(); } }}
              placeholder="“AI infra at climate startups, remote EU, not staff-level” — plain language, your words"
              className="w-full resize-none bg-transparent text-base leading-relaxed text-jh-body outline-none placeholder:text-jh-mute" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-jh-mute">Reads the public web — it spends tokens. The Scan above is free.</span>
              <button type="button" disabled={!intent.trim() || hunting || !user} onClick={() => void hunt()} className="btn-secondary btn-sm">{hunting ? <Word k="adding.hunt.hunting" /> : <Word k="adding.hunt.search-the-open-web" />} <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <MapPin className="h-4 w-4 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
            {places.length > 0 ? (
              <>
                <label className="flex items-center gap-2 text-jh-body">
                  <input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} />
                  <span><Word k="adding.hunt.only-roles-in" />{" "}<span className="font-medium text-jh-ink">{places.join(" · ")}</span>{" "}<Word k="adding.hunt.or-remote-from-there" /></span>
                </label>
                <Link href="/profile/targets?section=location" className="link text-xs"><Word k="adding.hunt.change" /></Link>
              </>
            ) : (
              <span className="text-jh-mute"><Word k="adding.hunt.no-location-set-the-hunt-leans" />{" "}<Link href="/profile/targets?section=location" className="link text-sm"><Word k="adding.hunt.set-your-location" /></Link></span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => <button key={ex} type="button" onClick={() => setIntent(ex)} className="rounded-full border border-jh-line px-3 py-1 text-xs text-jh-mute hover:border-jh-ink hover:text-jh-ink">{ex}</button>)}
          </div>

          {(hunting || done) && (
            <div className="space-y-3">
              <p className="text-sm text-jh-ink" role="status">
                <span className="font-display text-lg">{offers.length > 0 ? `${offers.length} candidate${offers.length === 1 ? "" : "s"}` : hunting ? <Word k="adding.hunt.hunting-the-open-web" /> : <Word k="adding.hunt.no-candidates" />}</span>
                <span className="ml-2 text-jh-mute">{done ? (offers.length ? <Word k="adding.hunt.found-review-them-below" /> : <Word k="adding.hunt.try-wider-words" />) : offers.length ? <Word k="adding.hunt.found-so-far-streaming-in" /> : <Word k="adding.hunt.casting-across-the-public-web" />}</span>
              </p>
              {sentences.length > 0 && (
                <div className="rounded-sm border border-jh-line">
                  <p className="flex items-center gap-2 border-b border-jh-line px-3 py-1.5 text-xs font-medium text-jh-ink">{hunting && <span className="h-2 w-2 animate-pulse rounded-full bg-jh-ink" aria-hidden />}{" "}<Word k="adding.hunt.reasoning" />{hunting ? " live" : ""}</p>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto px-3 py-2">
                    {sentences.map((s, i) => <p key={`${sentences.length}-${i}`} className={`text-sm leading-relaxed ${i === sentences.length - 1 ? "text-jh-ink" : "text-jh-mute"}`}>{s}</p>)}
                  </div>
                </div>
              )}
              {malformed > 0 && <p className="text-xs text-jh-mute">{malformed} candidate line{malformed === 1 ? " was" : "s were"} unreadable and skipped.</p>}
              {offers.length > 0 && (
                <>
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {offers.map((o) => {
                      const st = added[o.url];
                      return (
                        <li key={o.url} className="flex flex-col justify-between rounded-sm border border-jh-line p-3">
                          <div>
                            <p className="font-medium text-jh-ink">{o.title || <Word k="adding.hunt.untitled-role" />}</p>
                            <p className="flex items-center gap-1.5 text-sm text-jh-body"><CompanyLogo name={o.company} size={16} />{o.company}{o.location ? <span className="text-jh-mute"> · {o.location}</span> : null}</p>
                            {o.why && <p className="mt-2 text-xs text-jh-mute">{o.why}</p>}
                            <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-jh-mute">
                              <span className="rounded-full border border-jh-line px-1.5">unverified</span>
                              {o.postedHint && <span>{o.postedHint}</span>}
                              {o.ats && o.ats !== "other" && <span>{o.ats}</span>}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <a href={o.url} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs"><Word k="adding.hunt.posting" />{" "}<ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>
                            {st && st !== "adding"
                              ? <span className="flex items-center gap-1 text-xs text-jh-body"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {STATUS_TEXT[st] ?? <Word k="adding.hunt.added" />}</span>
                              : <button type="button" onClick={() => void add([o])} disabled={st === "adding"} className="btn-secondary btn-sm">{st === "adding" ? <Word k="adding.hunt.scoring" /> : <Word k="adding.hunt.add-to-inbox" />}</button>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3">
                    {notAdded.length > 1 && !hunting && <button type="button" onClick={() => void add(notAdded)} className="btn-secondary btn-sm"><Word k="adding.hunt.add-all" v={{ count: String(notAdded.length) }} /></button>}
                    <span className="text-xs text-jh-mute">Every candidate is unverified. Adding runs the posting check and a quick score, one small AI call each — 3.5 or more lands in your <Link href="/explore" className="link text-xs">inbox</Link><Word k="adding.hunt.the-rest-under-needs-review" /></span>
                  </div>
                </>
              )}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        </div>
      )}
    </section>
  );
}
