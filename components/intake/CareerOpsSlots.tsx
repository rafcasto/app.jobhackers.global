"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Check, Circle, Download, Upload, X } from "lucide-react";
import { Mono } from "@/components/pipeline/shared";
import type { SourceKind } from "@/lib/intake/targets";
import { useText } from "@/components/text/TextProvider";
import { ARTEFACTS_TEXT } from "@/lib/text/artefacts";

// career-ops' files, one slot each (True North › Import: profile.yml, _profile.md, portals.yml; Artefacts › Import: cv.md,
// article-digest.md): click or drop a file on the slot, see it read, see it in, replace or remove it
// there. A slot holds one file. State is a glyph and words, never colour alone (DESIGN_SYSTEM §2.2, §13).

export interface SlotFile { kind: SourceKind; file: string; what: string; template?: string }
export interface SlotState { name?: string; chars?: number; reading?: boolean; error?: string | null }

const ACCEPT = ".md,.docx,.txt,.pdf,.yml,.yaml,text/markdown,text/plain,application/pdf,application/yaml,text/yaml";

/** Drag-over state for a drop target; `onFiles` gets the dropped files. */
export function useDrop(onFiles: (files: FileList) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const has = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  return {
    over,
    handlers: {
      onDragEnter: (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); depth.current++; setOver(true); },
      onDragOver: (e: DragEvent) => { if (has(e)) { e.preventDefault(); e.stopPropagation(); } },
      onDragLeave: () => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); },
      onDrop: (e: DragEvent) => {
        if (!has(e)) return;
        e.preventDefault(); e.stopPropagation(); depth.current = 0; setOver(false);
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
      },
    },
  };
}

export default function CareerOpsSlots({ title, files, state, onFile, onRemove, footer }: {
  title: string;
  files: SlotFile[];
  state: Partial<Record<SourceKind, SlotState>>;
  onFile: (kind: SourceKind, file: File) => void;
  onRemove: (kind: SourceKind) => void;
  footer?: ReactNode;
}) {
  const added = files.filter((f) => state[f.kind]?.name).length;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="section-label">{title}</p>
        <p className="text-sm text-jh-mute" aria-live="polite"><Mono className="text-jh-ink">{added}</Mono> of <Mono>{files.length}</Mono> added</p>
      </div>
      <ol className={`grid gap-3 ${files.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`} aria-label="Files to import">
        {files.map((f) => <Slot key={f.kind} f={f} s={state[f.kind] ?? {}} onFile={(file) => onFile(f.kind, file)} onRemove={() => onRemove(f.kind)} />)}
      </ol>
      {footer}
    </div>
  );
}

function Slot({ f, s, onFile, onRemove }: { f: SlotFile; s: SlotState; onFile: (file: File) => void; onRemove: () => void }) {
  const tx = useText(ARTEFACTS_TEXT);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { over, handlers } = useDrop((list) => onFile(list[0]));
  const have = !!s.name;
  const frame = over ? "border-jh-ink bg-jh-mist" : have ? "border-jh-line bg-white" : "border-jh-line bg-white hover:border-jh-line-2 hover:bg-jh-mist/60";
  return (
    <li {...handlers} className={`relative flex min-h-[10rem] flex-col rounded-md border p-4 transition-colors duration-200 ease-out ${frame}`}>
      <input ref={input} id={id} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) onFile(file); e.target.value = ""; }} />
      <div className="flex items-start justify-between gap-2">
        <Mono className="font-semibold text-jh-ink">{f.file}</Mono>
        {s.reading ? <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-jh-mute" aria-hidden />
          : have ? <Check className="h-4 w-4 shrink-0 text-rb-green-dark" strokeWidth={2} aria-hidden />
          : <Circle className="h-4 w-4 shrink-0 text-jh-mute-2" strokeWidth={1.5} aria-hidden />}
      </div>
      <p className="mt-1 text-sm text-jh-mute">{f.what}</p>
      {/* Above the empty slot's stretched label, so it stays its own link. */}
      {f.template && <a href={f.template} download className="quiet relative z-10 mt-2 inline-flex w-fit items-center gap-1 text-xs"><Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{" "}{tx("artefacts.files.download-template")}</a>}

      <div className="mt-auto pt-4">
        {s.reading ? (
          <p role="status" className="text-sm text-jh-mute">{tx("artefacts.files.reading")}{s.name ? ` ${s.name}` : ""}…</p>
        ) : have ? (
          <div className="space-y-2">
            <p role="status" className="min-w-0 text-sm">
              <span className="block truncate text-jh-ink" title={s.name}>{s.name}</span>
              <span className="text-jh-mute">Added · <Mono>{(s.chars ?? 0).toLocaleString()}</Mono>{" "}{tx("artefacts.files.characters")}</span>
            </p>
            <div className="flex items-center gap-1">
              <label htmlFor={id} className="quiet cursor-pointer">{tx("artefacts.files.replace")}</label>
              <button type="button" onClick={onRemove} className="icon-btn icon-btn-danger icon-btn-tight ml-auto" aria-label={`Remove ${f.file}`}><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
            </div>
          </div>
        ) : (
          // The whole empty slot is the target: the label stretches over the card.
          <label htmlFor={id} className="cursor-pointer text-sm after:absolute after:inset-0 after:rounded-md after:content-['']">
            <span className="inline-flex items-center gap-1.5 font-display font-semibold text-jh-ink"><Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {over ? tx("artefacts.files.drop-to-add") : tx("artefacts.files.choose-file")}</span>
            {!over && <span className="text-jh-mute">{" "}{tx("artefacts.files.or-drop-it-here")}</span>}
            <span className="sr-only"> — {f.file}</span>
          </label>
        )}
        {s.error && <p role="alert" className="mt-2 text-sm text-jh-red">{s.error}</p>}
      </div>
    </li>
  );
}
