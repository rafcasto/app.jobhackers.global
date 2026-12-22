"use client";

import SectionPanel from "@/components/compass/SectionPanel";
import { mergeDoc, paths } from "@/lib/firestore/db";
import { sectionsFor } from "@/lib/compass/sections";
import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import type { SectionValues } from "@/lib/pipeline/types";

const STORIES = sectionsFor("story-bank")[0];

// Interview kit › STAR stories: the Story bank's own editor, in the page. The same section /story-bank edits and the
// same save (the workbook's story-bank), so there is one bank whichever page you write it on.
export default function StoryBankPanel({ uid, values, loading, company }: { uid: string | null | undefined; values: SectionValues | undefined; loading: boolean; company: string }) {
  async function save(next: SectionValues) {
    if (!uid) return;
    await mergeDoc(paths.workbook(uid), { [STORIES.key]: next });
    void recordSourceChanges(uid, [STORIES.key]);
  }
  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-jh-mute">Interview prep picks which story answers which question for {company || "this role"}; the same bank serves every application. {STORIES.ask}</p>
      {loading ? <p className="animate-pulse text-sm text-jh-mute">Loading…</p> : <SectionPanel def={STORIES} values={values} onSave={save} />}
    </div>
  );
}
