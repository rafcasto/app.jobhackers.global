"use client";

import { memo, useState } from "react";
import History from "@/components/editor/History";
import TextPreview from "@/components/editor/TextPreview";
import type { Call } from "@/lib/access/useApi";
import { fieldLabel } from "@/lib/text/layout";
import { ALL_TEXT, type TextEntry } from "@/lib/text/registry";
import { parseText, tokensOf, type TextMap } from "@/lib/text/types";

export const fieldId = (key: string) => `ed-${key}`;

/** What a field can ask for. One object for the whole page, so typing in one field redraws only that field. */
export interface FieldActions {
  call: Call;
  /** Undefined drops what was typed. */
  type: (key: string, value: string | undefined) => void;
  focus: (key: string) => void;
  dropDraft: (key: string) => void;
  /** Someone else changed it: keep what is typed here, or take theirs. */
  settle: (key: string, keep: boolean) => void;
}

/** One text to reword. What it was, the limits and its history show while it is in use. */
export default memo(function TextField({ k, typed, entry, live, clash, active, busy, actions, words }: {
  k: string; typed?: string; entry?: TextEntry; live: string; clash: boolean; active: boolean; busy: boolean; actions: FieldActions;
  /** For the preview under the field, where there is no room beside it. Given to the active field only. */
  words?: TextMap;
}) {
  const [past, setPast] = useState(false), [shown, setShown] = useState(false);
  const def = ALL_TEXT[k], draft = entry?.draft, value = typed ?? draft ?? live;
  const parsed = parseText(def, value), problem = "problem" in parsed ? parsed.problem : null, tokens = tokensOf(def.original);
  const isTyped = typed !== undefined, id = fieldId(k);
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-[24px] flex-wrap items-center gap-x-2">
        <label htmlFor={id} className="label !mb-0">{fieldLabel(k)}</label>
        {isTyped ? <span className="pill-visible !py-0.5">not saved</span> : draft !== undefined ? <span className="pill-neutral !py-0.5">draft</span> : live !== def.original && <span className="pill-neutral !py-0.5">changed</span>}
      </div>
      {/* Grows with its text; where the browser can't do that, `rows` is a close guess. */}
      <textarea id={id} data-text-field rows={Math.max(1, Math.ceil(value.length / 48))} className="field block resize-none !px-3 !py-2 [field-sizing:content]" value={value}
        onFocus={() => actions.focus(k)} onChange={(e) => { const v = e.target.value.replace(/\n/g, " "); actions.type(k, v === (draft ?? live) ? undefined : v); }}
        aria-invalid={!!problem} aria-describedby={problem ? `${id}-problem` : active ? `${id}-help` : undefined} />
      {problem && <p id={`${id}-problem`} role="alert" className="text-sm text-jh-red">{problem}</p>}
      {clash && (
        <div role="alert" className="space-y-2 rounded-sm bg-mkt-hid-soft p-3 text-sm text-jh-warn">
          <p><strong>Someone else just changed this.</strong> Theirs: “{draft ?? live}”</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => actions.settle(k, true)}>Keep mine</button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => actions.settle(k, false)}>Use theirs</button>
          </div>
        </div>
      )}
      {active && (
        <div className="space-y-1.5 text-xs text-jh-mute">
          {value !== def.original && <p className="break-words">Original: {def.original}</p>}
          <p id={`${id}-help`}>{value.trim().length} of {def.max} characters.{tokens.length > 0 && ` Keep ${tokens.map((t) => `{{${t}}}`).join(", ")}: the app fills it in.`}{k.startsWith("menu.") && " The page’s own heading, and other screens that mention this name, don’t change."}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {isTyped && <button type="button" className="quiet !text-xs" onClick={() => actions.type(k, undefined)}>Undo my change</button>}
            {!isTyped && draft !== undefined && <button type="button" className="quiet !text-xs" disabled={busy} onClick={() => actions.dropDraft(k)}>Discard draft</button>}
            {value !== def.original && <button type="button" className="quiet !text-xs" onClick={() => actions.type(k, (draft ?? live) === def.original ? undefined : def.original)}>Use the original</button>}
            <button type="button" className="quiet !text-xs" aria-expanded={past} onClick={() => setPast(!past)}>{past ? "Hide history" : "History"}</button>
            <button type="button" className="quiet !text-xs lg:hidden" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? "Hide preview" : "Preview"}</button>
          </div>
          {past && <History<string> key={entry?.at ?? 0} call={actions.call} id={k} show={(v) => v ?? `${def.original} (original)`} onUse={(v) => { const text = v ?? def.original; actions.type(k, text === (draft ?? live) ? undefined : text); }} />}
          {shown && words && <div className="lg:hidden"><TextPreview textKey={k} text={words} /></div>}
        </div>
      )}
    </div>
  );
});
