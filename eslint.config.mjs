import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "node_modules/**", "extension/dist/**", "lib/discover/careerops/**"]), // vendored career-ops code (scripts/sync-careerops.mjs)
]);
