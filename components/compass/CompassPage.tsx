"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ARTEFACTS_LABEL, TRUE_NORTH_LABEL } from "@/lib/nav";
import { useAuth } from "@/components/AuthProvider";
import { useSay, useText } from "@/components/text/TextProvider";
import { sayPage, saySchedule, saySection } from "@/lib/text/sections";
import SectionsPage from "@/components/profile/SectionsPage";
import type { SectionItem, SectionRow } from "@/components/profile/SectionList";
import Identity from "@/components/profile/Identity";
import { deleteField } from "firebase/firestore";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { ARTEFACTS_ICON, PAGES, findPage, listCount, sectionHref, sectionState, sectionSummary, sectionsFor, type PageKey } from "@/lib/compass/sections";
import type { Profile, SectionValues, Workbook } from "@/lib/pipeline/types";
import SectionPanel from "./SectionPanel";
import { trackedCompaniesText } from "@/lib/discover/starter";
import { companyFromHost } from "@/lib/extension/inbox";
import { SCAN_FILTERS_SECTION, scanFilterValues, targetDefaults } from "@/lib/discover/scanFilters";
import { candidateLocation } from "@/lib/compass/location";
import { JOB_BOARDS_SECTION, jobBoardNames } from "@/lib/discover/jobBoards";
import DiscoverByName from "./DiscoverByName";
import ArchetypePreview from "./ArchetypePreview";
import CvLead from "./CvLead";
import CoverageCheck from "./CoverageCheck";
import ScheduledScansView from "@/components/pipeline/ScheduledScansView";
import { CalendarClock } from "lucide-react";
import { SCHEDULE_COPY } from "@/lib/compass/schedule";
import { VOICE_DNA_TEMPLATE } from "@/lib/modes/careerops/voice-dna-template.generated";
import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import { NORTH_TEXT } from "@/lib/text/north";

/** Target companies' last section: the daily scan and quick-score mode (profile.scanSchedule / triageMode), not a workbook section. */
const SCHEDULE_SECTION = "schedule";
const SCHEDULE_ITEM = { key: SCHEDULE_SECTION, ...SCHEDULE_COPY, icon: CalendarClock };

/** Saving any of these changes what the AI reads the archetypes with (lib/server/searchProfile.ts) — so the cache is refreshed after. */
const PROFILE_SECTIONS = new Set(["roles", "seniority"]);

// Every Profile, Portals, CV and Story bank page is this component with a different key: the registry gives it
// the sections, the workbook gives it the values, SectionsPage gives it the layout.
export default function CompassPage({ page }: { page: PageKey }) {
  const tx = useText(NORTH_TEXT);
  const say = useSay();
  const def = useMemo(() => sayPage(findPage(page)!, say), [page, say]);
  const { user } = useAuth();
  const uid = user?.uid;
  const params = useSearchParams();
  const active = params.get("section");
  const { data: workbook, loading } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: profile } = useLiveDoc<Profile>(uid ? paths.profile(uid) : null);
  // Only the wording follows the editor; keys, fields and where a value is stored stay the registry's.
  const sections = useMemo(() => sectionsFor(page).map((s) => saySection(s, say)), [page, say]);
  // Article digest moved from Narrative to Artefacts: an old Narrative link to it lands on its new page.
  const router = useRouter();
  useEffect(() => { if (page === "narrative" && active === "digest") router.replace("/article-digest?section=digest"); }, [page, active, router]);

  // The Top 3 / 10 / 40 tiers became one tracked list. A workbook that still carries the tiers is folded
  // once, best first, and the old keys removed — so a member who ranked companies loses nothing.
  useEffect(() => {
    if (!uid || !workbook || page !== "companies") return;
    const tiers = ["top3", "top10", "top40"].filter((k) => workbook[k]);
    if (tiers.length === 0) return;
    const lines = [...tiers.flatMap((k) => (workbook[k]?.companies ?? "").split("\n")), ...(workbook.tracked?.companies ?? "").split("\n")].map((l) => l.trim()).filter(Boolean);
    const seen = new Set<string>();
    const merged = lines.filter((l) => { const k = l.split(/\s+[—–|]\s+|\s+-\s+/)[0].toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    void mergeDoc(paths.workbook(uid), { tracked: { companies: merged.join("\n") }, ...Object.fromEntries(tiers.map((k) => [k, deleteField()])) });
  }, [uid, workbook, page]);

  // career-ops has no Watchlist: its URLs fold into Tracked companies once (a bare URL is a valid tracked line,
  // named from its host), after the starter list the member was scanning if they never saved their own.
  useEffect(() => {
    if (!uid || !workbook || page !== "companies") return;
    const urls = (workbook.watchlist?.urls ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    if (urls.length === 0 && !workbook.watchlist) return;
    const current = trackedCompaniesText(workbook.tracked?.companies, { reserve: urls.length }).text.split("\n").map((l) => l.trim()).filter(Boolean);
    const added = urls.filter((u) => !current.some((l) => l.toLowerCase().includes(u.toLowerCase()))).map((u) => `${companyFromHost(u)} — ${u}`);
    void mergeDoc(paths.workbook(uid), { ...(urls.length ? { tracked: { companies: [...current, ...added].join("\n") } } : {}), watchlist: deleteField() });
  }, [uid, workbook, page]);

  // Tracked companies reads as career-ops' starter list until the member saves it (lib/discover/starter.ts): the
  // list Discover scans is the list shown here, and the first save makes it theirs.
  // Memoised: SectionPanel resets its draft whenever `values` changes identity.
  const trackedValues = useMemo(() => loading ? workbook?.tracked : { ...workbook?.tracked, companies: trackedCompaniesText(workbook?.tracked?.companies).text }, [workbook, loading]);
  // Scan filters: the editor holds only what the member wrote; an empty field follows Targets live and shows it as its
  // placeholder (`inherited`). The row summary reads the values the scan applies.
  const scanFilter = useMemo(() => scanFilterValues(workbook), [workbook]);
  const inherited = useMemo(() => {
    const d: Record<string, Record<string, { value: string; from: string }>> = targetDefaults(workbook);
    // One place, written once: each location field shows the other while it is empty (lib/compass/location.ts).
    const listed = (workbook?.location?.city ?? "").trim(), own = (workbook?.contact?.location ?? "").trim();
    if (!own && listed) d.contact = { location: { value: candidateLocation(workbook), from: "first Targets location" } };
    if (!listed && own) d.location = { city: { value: own, from: "Candidate location (Narrative)" } };
    return d;
  }, [workbook]);
  // Job boards read as career-ops' default (the template's enabled job_boards) until saved.
  const jobBoardVals = useMemo(() => loading ? workbook?.[JOB_BOARDS_SECTION] : { ...workbook?.[JOB_BOARDS_SECTION], boards: jobBoardNames(workbook).names.join("\n") }, [workbook, loading]);
  // A section stored in another section's fields.
  const storedValues = (key: string): SectionValues | undefined => {
    const st = sections.find((x) => x.key === key)?.storedIn;
    if (!st) return undefined;
    const src = workbook?.[st.section];
    return Object.fromEntries(Object.entries(st.fields).map(([f, from]) => [f, src?.[from] ?? ""]));
  };
  const valuesFor = (key: string) => sections.find((x) => x.key === key)?.storedIn ? storedValues(key) : key === "tracked" ? trackedValues : key === SCAN_FILTERS_SECTION ? (loading ? workbook?.[SCAN_FILTERS_SECTION] : scanFilter.saved) : key === JOB_BOARDS_SECTION ? jobBoardVals : workbook?.[key];

  const withSchedule = page === "companies";
  const items: SectionItem[] = [
    ...sections.map((s) => ({ key: s.key, label: s.label, title: s.title, ask: s.ask, href: sectionHref(def, s.key), icon: s.icon })),
    ...(withSchedule ? [{ ...saySchedule(SCHEDULE_ITEM, say), href: sectionHref(def, SCHEDULE_SECTION) }] : []),
  ];
  const rows: SectionRow[] = sections.map((s) => {
    const v = s.key === SCAN_FILTERS_SECTION && !loading ? scanFilter.values : valuesFor(s.key);
    const listField = s.fields.find((f) => f.kind === "list");
    const n = listField ? listCount(v, listField.key) : 0;
    return { key: s.key, state: sectionState(s, v), summary: sectionSummary(s, v), count: n ? String(n) : undefined };
  });
  if (withSchedule) {
    const sched = profile?.scanSchedule;
    rows.push({ key: SCHEDULE_SECTION, state: sched?.enabled ? "done" : "empty", summary: sched?.enabled ? `Daily at ${String(sched.hour ?? 7).padStart(2, "0")}:00 · quick score ${profile?.triageMode === "manual" ? "manual" : "automatic"}` : `Daily scan off · quick score ${profile?.triageMode === "manual" ? "manual" : "automatic"}` });
  }

  // After Targets › Target roles (or its context) is saved, the server reads the archetypes text again and the
  // preview under the box follows the cached profile. A failure here is a note, not a failed save.
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const refreshProfile = useCallback(async () => {
    if (!user) return;
    setRefreshing(true); setRefreshError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/search/profile", { method: "POST", headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) setRefreshError((await res.text().catch(() => "")) || "Couldn't read your archetypes just now.");
    } catch { setRefreshError("Couldn't reach the server to read your archetypes."); }
    finally { setRefreshing(false); }
  }, [user]);

  async function save(section: string, values: SectionValues) {
    if (!uid) return;
    const st = sections.find((x) => x.key === section)?.storedIn;
    if (st) { await mergeDoc(paths.workbook(uid), { [st.section]: Object.fromEntries(Object.entries(st.fields).map(([f, to]) => [to, values[f] ?? ""])) }); void recordSourceChanges(uid, [st.section]); return; }
    await mergeDoc(paths.workbook(uid), { [section]: values });
    void recordSourceChanges(uid, [section]);
    if (PROFILE_SECTIONS.has(section)) void refreshProfile();
  }

  const isMaterial = def.group === "materials";
  // Story bank opens from an application's Interview section: a link back there, and it reads as part of Interview.
  const from = params.get("from");
  const backToApp = page === "story-bank" && from?.startsWith("/pipeline/") ? from : null;
  const GROUP_EYEBROW = { profile: TRUE_NORTH_LABEL, search: "Find jobs", materials: ARTEFACTS_LABEL } as const;
  const hasSection = (key: string) => sections.some((s) => s.key === key) || (withSchedule && key === SCHEDULE_SECTION);
  return (
    <SectionsPage
      id={page}
      backHref={def.href}
      layout={def.group === "search" ? "rail" : "cards"}
      eyebrow={page === "story-bank" ? "Interview" : GROUP_EYEBROW[def.group]}
      title={def.title}
      intro={def.intro}
      identity={!isMaterial ? <Identity profile={profile} email={user?.email ?? ""} /> : undefined}
      lead={page === "companies" ? <div className="card divide-y divide-jh-line"><DiscoverByName workbook={workbook ?? null} bare /><CoverageCheck bare /></div> : page === "master-cv" ? <CvLead workbook={workbook ?? null} /> : backToApp ? <Link href={backToApp} className="quiet text-sm">{tx("north.back-to-the-application")}</Link> : undefined}
      items={items}
      rows={rows}
      active={active && hasSection(active) ? active : null}
      loading={loading}
      parent={page === "story-bank" ? { label: tx("north.pipeline"), href: backToApp ?? "/pipeline", mobileOnly: true } : isMaterial ? { label: TRUE_NORTH_LABEL, href: PAGES.find((p) => p.group === "profile")!.href, mobileOnly: true } : undefined}
      panel={(key) => {
        if (withSchedule && key === SCHEDULE_SECTION) return <ScheduledScansView embedded />;
        const s = sections.find((x) => x.key === key)!;
        const under = key === "roles" ? (f: { key: string }, draft: string) => (f.key === "archetypes" ? <ArchetypePreview uid={uid} draft={draft} saved={workbook?.roles?.archetypes ?? ""} refreshing={refreshing} error={refreshError} /> : null)
          // career-ops' onboarding copies voice-dna.template.md into place; here it is one click, only while the box is empty.
          : key === "voice-dna" ? (_f: { key: string }, draft: string) => (!draft.trim() ? <button type="button" onClick={() => void save("voice-dna", { dna: VOICE_DNA_TEMPLATE })} className="btn-secondary btn-sm mt-2">{tx("north.start-from-the-jobhackers-template")}</button> : null)
          : undefined;
        return <SectionPanel def={s} values={valuesFor(key)} onSave={(v) => save(key, v)} under={under} inherited={inherited[key]} />;
      }}
    />
  );
}

export { ARTEFACTS_ICON };
