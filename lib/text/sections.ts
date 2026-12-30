import { SCHEDULE_COPY } from "@/lib/compass/schedule";
import { PAGES, SECTIONS, findPage, type FieldDef, type PageDef, type SectionDef } from "@/lib/compass/sections";
import type { Say, TextDef, TextDefs } from "./types";

// Wording of the True North and Artefacts pages: page headings, sections, field labels, examples and help. The originals
// are read from the registry, which stays as written: the import prompt and the saved keys come from it, never from here.

const pageKey = (p: PageDef, part: "title" | "intro") => `pages.${p.key}.${part}`;
const sectionKey = (s: string, part: "label" | "title" | "ask") => `sections.${s}.${part}`;
const fieldKey = (s: string, f: FieldDef, part: "label" | "placeholder" | "help") => `sections.${s}.${f.key}.${part}`;
const room = (text: string) => Math.ceil((text.length * 1.4 + 20) / 10) * 10;

const north: Record<string, TextDef> = {}, artefacts: Record<string, TextDef> = {};
const into = (p: PageDef) => (p.group === "materials" ? artefacts : north);
/** The help that lists every market code is built from the code list, and an example over several lines is a format: both stay. */
const fixed = (s: SectionDef, f: FieldDef, text: string) => text.includes("\n") || (s.key === "language" && f.key === "markets" && text === f.help);

for (const p of PAGES) {
  into(p)[pageKey(p, "title")] = { where: `${p.label}, page heading`, original: p.title, max: 34 };
  into(p)[pageKey(p, "intro")] = { where: `${p.label}, line under the heading`, original: p.intro, max: room(p.intro) };
}
const section = (out: Record<string, TextDef>, at: string, key: string, s: Pick<SectionDef, "label" | "title" | "ask">) => {
  out[sectionKey(key, "label")] = { where: `${at}, name in the list`, original: s.label, max: 34 };
  out[sectionKey(key, "title")] = { where: `${at}, heading`, original: s.title, max: 60 };
  out[sectionKey(key, "ask")] = { where: `${at}, line under the heading`, original: s.ask, max: room(s.ask) };
};
for (const s of SECTIONS) {
  const p = findPage(s.page)!, out = into(p), at = `${p.label} › ${s.label}`;
  section(out, at, s.key, s);
  for (const f of s.fields) {
    out[fieldKey(s.key, f, "label")] = { where: `${at}, field label${s.fields.length === 1 && f.kind !== "switch" ? " (read aloud by screen readers)" : ""}`, original: f.label, max: Math.max(40, room(f.label)) };
    if (f.placeholder && !fixed(s, f, f.placeholder)) out[fieldKey(s.key, f, "placeholder")] = { where: `${at} › ${f.label}, example in the field`, original: f.placeholder, max: room(f.placeholder) };
    if (f.help && !fixed(s, f, f.help)) out[fieldKey(s.key, f, "help")] = { where: `${at} › ${f.label}, help`, original: f.help, max: room(f.help) };
  }
}
section(north, `Target companies › ${SCHEDULE_COPY.label}`, "schedule", SCHEDULE_COPY);

export const NORTH_SECTIONS: TextDefs = north;
export const ARTEFACT_SECTIONS: TextDefs = artefacts;

export const sayPage = (p: PageDef, say: Say): PageDef => ({ ...p, title: say(pageKey(p, "title"), p.title), intro: say(pageKey(p, "intro"), p.intro) });
const sayHead = <S extends Pick<SectionDef, "label" | "title" | "ask">>(key: string, s: S, say: Say): S =>
  ({ ...s, label: say(sectionKey(key, "label"), s.label), title: say(sectionKey(key, "title"), s.title), ask: say(sectionKey(key, "ask"), s.ask) });
/** The section as its page shows it. Keys, field kinds, limits and where values are stored don't change. */
export const saySection = (s: SectionDef, say: Say): SectionDef => ({
  ...sayHead(s.key, s, say),
  fields: s.fields.map((f) => ({
    ...f, label: say(fieldKey(s.key, f, "label"), f.label),
    ...(f.placeholder && { placeholder: say(fieldKey(s.key, f, "placeholder"), f.placeholder) }), ...(f.help && { help: say(fieldKey(s.key, f, "help"), f.help) }),
  })),
});
export const saySchedule = <S extends Pick<SectionDef, "label" | "title" | "ask">>(s: S, say: Say): S => sayHead("schedule", s, say);
