"use client";

import { useMemo } from "react";
import { useSay, useText } from "@/components/text/TextProvider";
import { saySection } from "@/lib/text/sections";
import SectionPanel from "@/components/compass/SectionPanel";
import { mergeDoc, paths } from "@/lib/firestore/db";
import { sectionsFor } from "@/lib/compass/sections";
import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import type { SectionValues } from "@/lib/pipeline/types";
import { INTERVIEW_TEXT } from "@/lib/text/interview";

const STORIES = sectionsFor("story-bank")[0];

// Interview kit › STAR stories: the Story bank's own editor, in the page. The same section /story-bank edits and the
// same save (the workbook's story-bank), so there is one bank whichever page you write it on.
export default function StoryBankPanel({ uid, values, loading, company }: { uid: string | null | undefined; values: SectionValues | undefined; loading: boolean; company: string }) {
  const tx = useText(INTERVIEW_TEXT);
  const say = useSay();
  const stories = useMemo(() => saySection(STORIES, say), [say]);
  async function save(next: SectionValues) {
    if (!uid) return;
    await mergeDoc(paths.workbook(uid), { [STORIES.key]: next });
    void recordSourceChanges(uid, [STORIES.key]);
  }
  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-jh-mute">{tx("interview.stories.interview-prep-picks-which-story-answers")}{" "}{company || tx("interview.stories.this-role")}{tx("interview.stories.the-same-bank-serves-every-application", { ask: stories.ask })}</p>
      {loading ? <p className="animate-pulse text-sm text-jh-mute">{tx("interview.stories.loading")}</p> : <SectionPanel def={stories} values={values} onSave={save} />}
    </div>
  );
}
