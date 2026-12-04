"use client";

import { useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SectionsPage from "@/components/profile/SectionsPage";
import type { SectionItem, SectionRow } from "@/components/profile/SectionList";
import Identity from "@/components/profile/Identity";
import { deleteField } from "firebase/firestore";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { ARTEFACTS_ICON, PAGES, findPage, listCount, sectionHref, sectionState, sectionSummary, sectionsFor, type PageKey } from "@/lib/compass/sections";
import type { Profile, SectionValues, Workbook } from "@/lib/pipeline/types";
import SectionPanel from "./SectionPanel";
import TrueNorthStatement from "./TrueNorthStatement";

// Every Compass and Artefacts page is this component with a different key: the registry gives it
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

  const items: SectionItem[] = sections.map((s) => ({ key: s.key, label: s.label, title: s.title, ask: s.ask, href: sectionHref(def, s.key), icon: s.icon }));
  const rows: SectionRow[] = sections.map((s) => {
    const v = workbook?.[s.key];
    const listField = s.fields.find((f) => f.kind === "list");
    const n = listField ? listCount(v, listField.key) : 0;
    return { key: s.key, state: sectionState(s, v), summary: sectionSummary(s, v), count: n ? String(n) : undefined };
  });

  async function save(section: string, values: SectionValues) {
    if (!uid) return;
    await mergeDoc(paths.workbook(uid), { [section]: values });
  }

  const isArtefact = def.group === "artefacts";
  return (
    <SectionsPage
      id={page}
      backHref={def.href}
      eyebrow={isArtefact ? "Artefacts" : "JobHacker Compass"}
      title={def.title}
      intro={def.intro}
      identity={!isArtefact ? <Identity profile={profile} email={user?.email ?? ""} /> : undefined}
      lead={page === "true-north" ? <TrueNorthStatement workbook={workbook} /> : undefined}
      items={items}
      rows={rows}
      active={active && sections.some((s) => s.key === active) ? active : null}
      loading={loading}
      parent={isArtefact ? { label: "Artefacts", href: PAGES.find((p) => p.group === "artefacts")!.href, mobileOnly: true } : undefined}
      panel={(key) => { const s = sections.find((x) => x.key === key)!; return <SectionPanel def={s} values={workbook?.[key]} onSave={(v) => save(key, v)} />; }}
    />
  );
}

export { ARTEFACTS_ICON };
