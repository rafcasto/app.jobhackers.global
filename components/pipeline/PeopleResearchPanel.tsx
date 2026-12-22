"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { runMode } from "@/lib/modes/client";
import { threadFor } from "@/lib/pipeline/cadence";
import { linkPatch, onApplication } from "@/lib/pipeline/contacts";
import { parseStopNote } from "@/lib/pipeline/evaluation";
import { PEOPLE_MAX_SEARCHES, linkedinSearchUrl, parsePeople, peopleAsk, savedMatch, targetNotes, warmLeads, type PersonTarget } from "@/lib/pipeline/peopleResearch";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Contact } from "@/lib/pipeline/types";
import { ApplicationContacts } from "./ApplicationPeople";
import ComposerSheet from "./ComposerSheet";
import { fmtDate } from "./shared";

const noop = () => {};
const sameCompany = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// People research: career-ops' contacto, the half that finds the person (lib/pipeline/peopleResearch.ts). In the
// mode's own order: someone you already know at the company first (Step 0), then ONE person confirmed on the public
// web in at most three searches (Steps 1–3), any others that search happened to confirm (Step 6), and nothing saved
// until you press Save (Step 7). The first message to a saved person is the composer's (Step 4). Rendered inside
// <SheetInline fixed>: the same header, body and sticky action as the other two outreach tools.
export default function PeopleResearchPanel({ app, pipeline, emailHref }: { app: Application; pipeline: Pipeline; emailHref: string }) {
  const uid = pipeline.uid;
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composeId, setComposeId] = useState<string | null>(null);

  const warm = useMemo(() => warmLeads(pipeline.contacts, app), [pipeline.contacts, app]);
  const found = app.people ?? null;
  const composeFor = composeId ? pipeline.contacts.find((c) => c.id === composeId) ?? null : null;

  async function find() {
    if (!pipeline.user || !uid) return;
    setRunning(true); setError(null);
    try {
      const token = await pipeline.user.getIdToken();
      const known = pipeline.contacts.filter((c) => sameCompany(c.company, app.company));
      // Finding a person needs the role and the company, not the member's CV: no profile rides along.
      const full = await runMode({ token, mode: "people", messages: [{ role: "user", content: peopleAsk(app, known) }], context: {} }, noop);
      const parsed = parsePeople(full);
      if (!parsed) {
        const halted = parseStopNote(full);
        const tail = full.trim().split("\n").pop()?.replace(/^_+|_+$/g, "") ?? "";
        throw new Error(halted ? `The search stopped before the end (${halted}). Run it again.` : tail && tail.length < 300 ? tail : "The search came back unreadable. Run it again.");
      }
      await patchDoc(paths.application(uid, app.id), { people: { ...parsed, at: pipeline.today } });
    } catch (e) { setError(e instanceof Error ? e.message : "The search didn't complete."); }
    finally { setRunning(false); }
  }

  /** Step 7: save on the member's click only. A person already in the phonebook is linked, not duplicated. */
  async function save(t: PersonTarget) {
    if (!uid) return;
    setBusy(t.name); setError(null);
    try {
      const existing = savedMatch(pipeline.contacts, t, app.company);
      if (existing) await patchDoc(paths.contact(uid, existing.id), linkPatch(existing, app.id));
      else await createDoc(paths.contacts(uid), { name: t.name, company: app.company, type: t.type, title: t.title, linkedin: t.linkedin, email: "", applicationId: app.id, applicationIds: [app.id], notes: targetNotes(t) });
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(null); }
  }

  /** Step 0: put a saved contact on this role. `spoken`: the member says they really have talked — an internal referral. */
  async function linkWarm(c: Contact, spoken: boolean) {
    if (!uid) return;
    setBusy(c.id); setError(null);
    try { await patchDoc(paths.contact(uid, c.id), { ...linkPatch(c, app.id), ...(spoken ? { type: "internal-referral" } : {}) }); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't link."); }
    finally { setBusy(null); }
  }

  return (
    <>
      <Sheet title={`People — ${app.company}`} eyebrow={`Tracker · ${app.role}`} onClose={noop}
        description="A named person reads you before the form does. Start with who you already know here; search the public web only if you need to."
        footer={<SheetFooter primary={{ label: found ? "Search again" : `Find someone at ${app.company}`, onClick: find, busy: running, busyLabel: "Searching the public web…", disabled: !pipeline.user }} />}>
        <div className="space-y-8">
          {warm.length > 0 && (
            <section className="space-y-3 rounded-sm border border-jh-line bg-jh-mist/40 p-4" aria-label="People you already know here">
              <div>
                <h3 className="font-display text-sm font-semibold text-jh-ink">You already know {warm.length === 1 ? "someone" : `${warm.length} people`} at {app.company}</h3>
                <p className="mt-0.5 text-xs text-jh-mute">A real prior conversation beats a cold search. If you have spoken, ask them for a referral directly.</p>
              </div>
              <ul className="space-y-3">
                {warm.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-ui font-semibold text-jh-ink">{c.name}</span>
                      <span className="block truncate text-sm text-jh-mute">{[c.title, CONTACT_TYPE_LABEL[c.type]].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <button type="button" className="quiet text-xs" disabled={!!busy} onClick={() => void linkWarm(c, true)} title="Links them as an internal referral: the message will ask directly">We&rsquo;ve spoken before</button>
                      <button type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => void linkWarm(c, false)}>{busy === c.id ? "Linking…" : "Add to this role"}</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ApplicationContacts app={app} pipeline={pipeline} title="On this role"
            empty="No one yet. Find someone below, or add a person you already have in mind."
            rowAction={(c) => (
              <>
                <button type="button" className="quiet text-xs" onClick={() => setComposeId(c.id)}>LinkedIn note</button>
                {c.email?.includes("@") && <Link href={emailHref} className="quiet text-xs">Email</Link>}
              </>
            )} />

          <section className="space-y-3" aria-label="Found on the public web" aria-live="polite">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="section-label">Found on the public web{found?.at ? <span className="ml-2 font-mono text-xs font-normal normal-case tracking-normal">{fmtDate(found.at)}</span> : null}</h3>
              <a href={linkedinSearchUrl(app.company, app.role)} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs">Search LinkedIn yourself <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>
            </div>
            {running ? (
              <p className="flex items-center gap-2 text-sm text-jh-mute" role="status"><span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-jh-mute" aria-hidden /> Looking for the hiring manager, then the recruiter, then a peer — {PEOPLE_MAX_SEARCHES} searches at most. About a minute.</p>
            ) : !found ? (
              <p className="max-w-prose text-sm text-jh-mute">Nothing searched yet. The search looks for one person it can confirm on a public page — the hiring manager first — and never guesses a name.</p>
            ) : found.targets.length === 0 ? (
              <p className="max-w-prose text-sm text-jh-body">No one could be confirmed on a public page, and names are never guessed. Try LinkedIn yourself, then add the person by hand.</p>
            ) : (
              <ul className="space-y-3">
                {found.targets.map((t) => <TargetCard key={t.name} t={t} saved={savedMatch(pipeline.contacts, t, app.company)} appId={app.id} busy={busy === t.name} disabled={!!busy || !uid} onSave={() => void save(t)} />)}
              </ul>
            )}
            {!running && found && (found.unconfirmed.length > 0 || found.note) && (
              <div className="space-y-1 text-xs text-jh-mute">
                {found.note && <p className="max-w-prose">{found.note}</p>}
                {found.unconfirmed.length > 0 && <p className="max-w-prose">Not confirmed: {found.unconfirmed.join(" · ")}</p>}
              </div>
            )}
            {!running && found && found.targets.length > 0 && <p className="max-w-prose text-xs text-jh-mute">From public pages, which go stale. Open the source before you write. Nothing is saved or sent until you say so.</p>}
          </section>
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        </div>
      </Sheet>
      {composeFor && <ComposerSheet thread={threadFor(composeFor, pipeline.touches, app, pipeline.cadence, pipeline.today)} pipeline={pipeline} onClose={() => setComposeId(null)} />}
    </>
  );
}

/** One found person. The primary one carries the emphasis; the others are quieter. Save is the only write. */
function TargetCard({ t, saved, appId, busy, disabled, onSave }: { t: PersonTarget; saved: Contact | null; appId: string; busy: boolean; disabled: boolean; onSave: () => void }) {
  const on = !!saved && onApplication(saved, appId);
  return (
    <li className={`rounded-md border p-4 ${t.primary ? "border-jh-line-2 bg-white shadow-jh-1" : "border-jh-line"}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          {t.primary && <p className="fl-eyebrow mb-1">Best first contact</p>}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`font-display text-jh-ink ${t.primary ? "text-base font-semibold" : "text-ui font-medium"}`}>{t.name}</span>
            <span className="pill-neutral">{CONTACT_TYPE_LABEL[t.type]}</span>
          </p>
          {t.title && <p className="text-sm text-jh-mute">{t.title}</p>}
          {t.why && <p className="mt-2 max-w-prose text-sm leading-relaxed text-jh-body">{t.why}</p>}
          {t.hook && <p className="mt-2 max-w-prose text-sm leading-relaxed text-jh-body"><span className="font-medium text-jh-ink">To mention: </span>{t.hook}</p>}
          {(t.source || t.linkedin) && (
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {t.source && <a href={t.source} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs">Source <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>}
              {t.linkedin && <a href={t.linkedin} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs">LinkedIn profile <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>}
            </p>
          )}
        </div>
        {on
          ? <p className="flex items-center gap-1.5 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> On this role</p>
          : <button type="button" className={t.primary ? "btn-primary btn-sm" : "btn-secondary btn-sm"} disabled={disabled} onClick={onSave}>{busy ? "Saving…" : saved ? "Add to this role" : "Save to this role"}</button>}
      </div>
    </li>
  );
}
