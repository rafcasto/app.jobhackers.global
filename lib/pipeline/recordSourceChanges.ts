import { mergeDoc, paths } from "../firestore/db";
import { todayISO } from "./cadence";
import { SECTION_SOURCES } from "./sourceChanges";

// The write half of lib/pipeline/sourceChanges.ts, apart so the pure half loads without Firebase.

/** Record today as the change day of every primary source these sections belong to. */
export async function recordSourceChanges(uid: string, sections: string[]): Promise<void> {
  const names = [...new Set(sections.flatMap((s) => SECTION_SOURCES[s] ?? []))];
  if (!names.length) return;
  const day = todayISO();
  await mergeDoc(paths.profile(uid), { sourcesChangedAt: Object.fromEntries(names.map((n) => [n, day])) });
}
