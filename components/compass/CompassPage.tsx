"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SectionsPage from "@/components/profile/SectionsPage";
import type { SectionItem, SectionRow } from "@/components/profile/SectionList";
import Identity from "@/components/profile/Identity";
import { deleteField } from "firebase/firestore";
import Link from "next/link";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { ARTEFACTS_ICON, PAGES, findPage, listCount, sectionHref, sectionState, sectionSummary, sectionsFor, type PageKey } from "@/lib/compass/sections";
import type { Profile, SectionValues, Workbook } from "@/lib/pipeline/types";
import SectionPanel from "./SectionPanel";
import { trackedCompaniesText } from "@/lib/discover/starter";
import { companyFromHost } from "@/lib/extension/inbox";
import { SCAN_FILTERS_SECTION, scanFilterValues, targetDefaults } from "@/lib/discover/scanFilters";
import { candidateLocation } from "@/lib/compass/location";
import { JOB_BOARDS_SECTION, jobBoardNames } from "@/lib/discover/jobBoards";
import TrueNorthStatement from "./TrueNorthStatement";
import DiscoverByName from "./DiscoverByName";
import ArchetypePreview from "./ArchetypePreview";
import ArchetypeTitles from "./ArchetypeTitles";
import CvLead from "./CvLead";
import CoverageCheck from "./CoverageCheck";
import TitleFilterAudit from "./TitleFilterAudit";
import { SEEK_SEARCHES_MAX, SEEK_SECTION, seekSearchName, seekSearches } from "@/lib/discover/seekSearches";
import type { SearchProfile } from "@/lib/search/expand";
import { VOICE_DNA_TEMPLATE } from "@/lib/modes/careerops/voice-dna-template.generated";
import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";

/** Saving any of these changes what the AI reads the archetypes with (lib/server/searchProfile.ts) — so the cache is refreshed after. */
const PROFILE_SECTIONS = new Set(["roles", "seniority", "industry"]);

// Every Profile, Portals, CV and Story bank page is this component with a different key: the registry gives it
// the sections, the workbook gives it the values, SectionsPage gives it the layout.
export default function CompassPage({ page }: { page: PageKey }) {
  const def = findPage(page)!;
  const { user } = useAuth();
  const uid = user?.uid;
  const params = useSearchParams();
  const active = params.get("section");
  const { data: workbook, loading } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: profile } = useLiveDoc<Profile>(uid ? paths.profile(uid) : null);
  const sections = useMemo(() => sectionsFor(page), [page]);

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
  // A section stored in another section's fields (Portals › Title filter lives in roles.keywords / roles.exclude).
  const storedValues = (key: string): SectionValues | undefined => {
    const st = sections.find((x) => x.key === key)?.storedIn;
    if (!st) return undefined;
    const src = workbook?.[st.section];
    return Object.fromEntries(Object.entries(st.fields).map(([f, from]) => [f, src?.[from] ?? ""]));
  };
  const valuesFor = (key: string) => sections.find((x) => x.key === key)?.storedIn ? storedValues(key) : key === "tracked" ? trackedValues : key === SCAN_FILTERS_SECTION ? (loading ? workbook?.[SCAN_FILTERS_SECTION] : scanFilter.saved) : key === JOB_BOARDS_SECTION ? jobBoardVals : workbook?.[key];

  const items: SectionItem[] = sections.map((s) => ({ key: s.key, label: s.label, title: s.title, ask: s.ask, href: sectionHref(def, s.key), icon: s.icon }));
  const rows: SectionRow[] = sections.map((s) => {
    const v = s.key === SCAN_FILTERS_SECTION && !loading ? scanFilter.values : valuesFor(s.key);
    const listField = s.fields.find((f) => f.kind === "list");
    const n = listField ? listCount(v, listField.key) : 0;
    return { key: s.key, state: sectionState(s, v), summary: sectionSummary(s, v), count: n ? String(n) : undefined };
  });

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
  const GROUP_EYEBROW = { profile: "Profile", search: "Find jobs", materials: "CV & stories" } as const;
  return (
    <SectionsPage
      id={page}
      backHref={def.href}
      layout={def.group === "search" ? "rail" : "cards"}
      eyebrow={GROUP_EYEBROW[def.group]}
      title={def.title}
      intro={def.intro}
      identity={!isMaterial ? <Identity profile={profile} email={user?.email ?? ""} /> : undefined}
      lead={page === "true-north" ? <TrueNorthStatement workbook={workbook} /> : page === "companies" ? <div className="space-y-4"><DiscoverByName workbook={workbook ?? null} /><CoverageCheck /></div> : page === "master-cv" ? <CvLead workbook={workbook ?? null} /> : undefined}
      items={items}
      rows={rows}
      active={active && sections.some((s) => s.key === active) ? active : null}
      loading={loading}
      parent={isMaterial ? { label: "Profile", href: PAGES.find((p) => p.group === "profile")!.href, mobileOnly: true } : undefined}
      panel={(key) => {
        const s = sections.find((x) => x.key === key)!;
        const under = key === "roles" ? (f: { key: string }, draft: string) => (f.key === "archetypes" ? <ArchetypePreview uid={uid} draft={draft} saved={workbook?.roles?.archetypes ?? ""} refreshing={refreshing} error={refreshError} /> : null)
          // career-ops' onboarding copies voice-dna.template.md into place; here it is one click, only while the box is empty.
          : key === "title-filter" ? (f: { key: string }, draft: string) => <><ArchetypeTitles uid={uid} field={f.key} draft={draft} />{f.key === "keywords" ? <TitleFilterAudit uid={uid} draft={draft} /> : null}</>
          // scan-seek.mjs's pre-flight check, as the member types: a line it would refuse is named here, and left out of scans.
          : key === SEEK_SECTION ? (f: { key: string }, draft: string) => <SeekPreview uid={uid ?? null} workbook={workbook ?? null} field={f.key} draft={draft} />
          : key === "voice-dna" ? (_f: { key: string }, draft: string) => (!draft.trim() ? <button type="button" onClick={() => void save("voice-dna", { dna: VOICE_DNA_TEMPLATE })} className="btn-secondary btn-sm mt-2">Start from career-ops&rsquo; template</button> : null)
          : undefined;
        return <SectionPanel def={s} values={valuesFor(key)} onSave={(v) => save(key, v)} under={under} inherited={inherited[key]} />;
      }}
    />
  );
}

/**
 * Under SEEK's fields, as the member edits: what Explore will search and which of their settings it came from (under the
 * switch), and the custom lines scan-seek.mjs's pre-flight check would refuse (under Custom searches).
 */
function SeekPreview({ uid, workbook, field, draft }: { uid: string | null; workbook: Workbook | null; field: string; draft: string }) {
  const { data: sp } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  const primary = (sp?.archetypes ?? []).filter((a) => a.fit === "primary").map((a) => a.name);
  const seek = workbook?.[SEEK_SECTION] ?? {};
  const r = seekSearches({ ...workbook, [SEEK_SECTION]: { ...seek, [field]: draft } }, primary);
  if (field === "searches") {
    if (!r.invalid.length) return null;
    return <div className="mt-2 space-y-1 text-sm">{r.invalid.map((x) => <p key={x.line} className="text-jh-red">“{x.line}” won&rsquo;t run: {x.error}</p>)}</div>;
  }
  if (field !== "enabled") return null;
  if (r.off) return <p className="mt-2 text-sm text-jh-mute">Off — the scan won&rsquo;t search SEEK.</p>;
  const { basis } = r;
  if (r.origin === "derived" && !basis.sites.length) return <p className="mt-2 text-sm text-jh-mute">Nothing to search yet: add New Zealand or Australia (or a city there) to your <Link href="/portals?section=scan-filters" className="link text-sm">Location filter</Link>.</p>;
  if (r.origin === "derived" && !basis.keywords.length) return <p className="mt-2 text-sm text-jh-mute">Nothing to search yet: add your roles to the <Link href="/portals?section=title-filter" className="link text-sm">Title filter</Link> or <Link href="/profile/targets?section=roles" className="link text-sm">Target roles</Link>.</p>;
  return (
    <div className="mt-2 space-y-1 text-sm text-jh-mute">
      <p>{r.origin === "custom" ? "Your custom searches:" : <>From your {basis.keywordsFrom} and Location filter{basis.daterange ? `, listed in the last ${basis.daterange} days` : ""}:</>}</p>
      <ul className="list-disc pl-5 text-jh-ink">{r.searches.map((x) => <li key={seekSearchName(x)}>{seekSearchName(x)}</li>)}</ul>
      {r.dropped > 0 && <p>Only the first {SEEK_SEARCHES_MAX} run each scan; {r.dropped} more {r.dropped === 1 ? "waits" : "wait"}.</p>}
      <p>Runs in your browser through the JobHackers extension.</p>
    </div>
  );
}

export { ARTEFACTS_ICON };
