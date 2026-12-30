"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import type { FieldDef, SectionDef } from "@/lib/compass/sections";
import type { SectionValues } from "@/lib/pipeline/types";
import { useText } from "@/components/text/TextProvider";
import { NORTH_TEXT } from "@/lib/text/north";

// One editor for every section: the fields the registry names, one Save, a saved line.
// Labels recede (.label), values lead (15px ink). A counter is mono and red only over its limit.
export default function SectionPanel({ def, values, onSave, under, inherited }: { def: SectionDef; values: SectionValues | undefined; onSave: (next: SectionValues) => Promise<void>; /** Something to show under a field, given the field and its draft — a preview, a reading. */ under?: (field: FieldDef, draft: string) => ReactNode; /** What an empty field uses instead, and where that comes from (lib/discover/scanFilters.ts targetDefaults). */ inherited?: Record<string, { value: string; from: string }> }) {
  const tx = useText(NORTH_TEXT);
  const [draft, setDraft] = useState<SectionValues>(() => fromValues(def, values));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // When the saved values change under the editor (a save, an intake apply), the draft resets to them. A reworded label
  // is the same section: it must not cost a member what they have typed.
  const [seen, setSeen] = useState({ def, values });
  if (seen.def.key !== def.key || seen.values !== values) { setSeen({ def, values }); setDraft(fromValues(def, values)); }

  const dirty = def.fields.some((f) => (draft[f.key] ?? "") !== (values?.[f.key] ?? ""));
  const over = def.fields.some((f) => f.limit && (draft[f.key] ?? "").length > f.limit);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (over) return;
    setBusy(true); setError(null); setSaved(false);
    try { await onSave(draft); setSaved(true); setTimeout(() => setSaved(false), 2500); }
    catch (err) { setError(err instanceof Error ? err.message : "Couldn't save."); }
    finally { setBusy(false); }
  }

  const single = def.fields.length === 1;
  return (
    <form onSubmit={save} className="space-y-4">
      {def.fields.map((f) => (
        <div key={f.key}>
          {/* A single-field section uses the h2 as its label — don't repeat the word. */}
          {!single && f.kind !== "switch" && <label htmlFor={`${def.key}-${f.key}`} className="label">{f.label}</label>}
          <Field id={`${def.key}-${f.key}`} def={f} value={draft[f.key] ?? ""} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} ariaLabel={single ? f.label : undefined} inherited={inherited?.[f.key]?.value} />
          {inherited?.[f.key] && !(draft[f.key] ?? "").trim() && <p className="mt-1 text-xs text-jh-ink">{tx("north.using-your-type-here-only-to", { from: inherited[f.key].from })}</p>}
          <Under def={f} value={draft[f.key] ?? ""} />
          {under?.(f, draft[f.key] ?? "")}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="submit" className="btn-primary" disabled={busy || !dirty || over}>{busy ? tx("north.saving") : tx("north.save")}</button>
        {saved && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}{tx("north.saved")}</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </form>
  );
}

function fromValues(def: SectionDef, values: SectionValues | undefined): SectionValues {
  return Object.fromEntries(def.fields.map((f) => [f.key, values?.[f.key] ?? ""]));
}

function Field({ id, def, value, onChange, ariaLabel, inherited }: { id: string; def: FieldDef; value: string; onChange: (v: string) => void; ariaLabel?: string; inherited?: string }) {
  const tx = useText(NORTH_TEXT);
  const placeholder = inherited || undefined;
  if (def.kind === "switch") {
    const on = value !== "off";
    return (
      <div className="flex items-center gap-3">
        <button id={id} type="button" role="switch" aria-checked={on} aria-label={ariaLabel} onClick={() => onChange(on ? "off" : "on")}
          className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jh-ink ${on ? "bg-jh-ink" : "bg-jh-line"}`}>
          <span aria-hidden className={`inline-block h-5 w-5 rounded-full bg-white shadow-jh-1 transition-transform duration-200 ease-out ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} />
        </button>
        {!ariaLabel && <label htmlFor={id} className="cursor-pointer text-ui text-jh-ink">{def.label}</label>}
      </div>
    );
  }
  const invalid = !!def.limit && value.length > def.limit;
  if (def.kind === "text") return <input id={id} className="field h-11 py-0" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? def.placeholder} aria-label={ariaLabel} aria-invalid={invalid || undefined} />;
  return <textarea id={id} className="field resize-none text-ui" rows={def.rows ?? (def.kind === "list" ? 5 : 4)} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? def.placeholder ?? (def.kind === "list" ? tx("north.one-per-line") : undefined)} aria-label={ariaLabel} aria-invalid={invalid || undefined} />;
}

function Under({ def, value }: { def: FieldDef; value: string }) {
  if (!def.help && !def.limit) return null;
  const over = !!def.limit && value.length > def.limit;
  return (
    <div className="mt-1 flex items-baseline justify-between gap-3">
      {def.help ? <p className="text-xs text-jh-mute">{def.help}</p> : <span />}
      {def.limit && <span className={`font-mono text-xs tabular-nums ${over ? "text-jh-red" : "text-jh-mute"}`} role={over ? "alert" : undefined}>{value.length} / {def.limit}</span>}
    </div>
  );
}
