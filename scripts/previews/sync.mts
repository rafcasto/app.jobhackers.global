import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PAGES, buildPreviews, fileOf } from "./build.mts";

const built = await buildPreviews();
for (const p of PAGES) {
  mkdirSync(dirname(fileOf(p)), { recursive: true });
  writeFileSync(fileOf(p), JSON.stringify(built[p], null, 1) + "\n");
  console.log(`${p}: ${built[p].keys.length} texts on ${built[p].shots.length} screens`);
}
