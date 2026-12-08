import "server-only";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_MAX_AGE_DAYS, MIN_REGISTER_ROWS, REGISTER_CONTENT_API, REGISTER_PAGE, buildRegisterIndex, cacheAgeDays, fetchRegisterCsv, isCacheFresh, parseRegister, pickRegisterCsvUrl } from "@/lib/discover/careerops/sponsor-check.mjs";
import { DEFAULT_USER_AGENT } from "@/lib/discover/careerops/upstream/user-agent.mjs";

// The register behind career-ops' sponsor-check.mjs, held on the server: refreshCache's steps (the CSV discovered
// through the GOV.UK Content API — its URL changes with every publication — downloaded, parsed, refused when it parses
// to fewer than MIN_REGISTER_ROWS), with the parsed index kept in memory and the CSV in the function's temporary folder,
// re-downloaded after upstream's 7 days. One download serves every member's lookups.

export interface RegisterMeta { fetchedAt: string; sourceUrl: string; publishedAt: string | null; registerPage: string; rowCount: number; organisationCount: number }
type Loaded = { index: unknown; meta: RegisterMeta };

const CSV = join(tmpdir(), "jobhackers-sponsor-register.csv");
const META = join(tmpdir(), "jobhackers-sponsor-register.meta.json");
const g = globalThis as unknown as { __sponsorRegister?: Loaded; __sponsorLoading?: Promise<Loaded> };

function fromText(csvText: string, meta: RegisterMeta): Loaded {
  const parsed = parseRegister(csvText) as { organisations: object[] };
  return { index: buildRegisterIndex(parsed.organisations), meta };
}

async function download(): Promise<Loaded> {
  const headers = { "User-Agent": DEFAULT_USER_AGENT as string, Accept: "application/json" };
  const api = await fetch(REGISTER_CONTENT_API, { headers, signal: AbortSignal.timeout(30_000) });
  if (!api.ok) throw new Error(`GOV.UK Content API returned HTTP ${api.status} for the sponsor register`);
  const source = pickRegisterCsvUrl(await api.json()) as { url: string; publishedAt: string | null };
  const { res, url } = (await fetchRegisterCsv(source.url, { timeoutMs: 60_000 })) as { res: Response; url: string };
  if (!res.ok) throw new Error(`register CSV download returned HTTP ${res.status} (${url})`);
  const csvText = await res.text();
  const parsed = parseRegister(csvText) as { organisations: object[]; rowCount: number };
  if (parsed.rowCount < (MIN_REGISTER_ROWS as number)) throw new Error(`the register parsed to only ${parsed.rowCount} rows — refusing a truncated register, since every lookup would read as "not found".`);
  const meta: RegisterMeta = { fetchedAt: new Date().toISOString(), sourceUrl: url, publishedAt: source.publishedAt, registerPage: REGISTER_PAGE as string, rowCount: parsed.rowCount, organisationCount: parsed.organisations.length };
  try { writeFileSync(`${CSV}.tmp`, csvText); renameSync(`${CSV}.tmp`, CSV); writeFileSync(META, JSON.stringify(meta)); } catch { /* the memory copy still serves this instance */ }
  return { index: buildRegisterIndex(parsed.organisations), meta };
}

/** The register index, fresh within upstream's 7 days: memory, then the temp file, then GOV.UK. */
export async function sponsorRegister(): Promise<Loaded> {
  const fresh = (m: RegisterMeta | undefined) => !!m && isCacheFresh(m, DEFAULT_MAX_AGE_DAYS);
  if (g.__sponsorRegister && fresh(g.__sponsorRegister.meta)) return g.__sponsorRegister;
  if (!g.__sponsorRegister && existsSync(META) && existsSync(CSV)) {
    try {
      const meta = JSON.parse(readFileSync(META, "utf8")) as RegisterMeta;
      if (fresh(meta)) return (g.__sponsorRegister = fromText(readFileSync(CSV, "utf8"), meta));
    } catch { /* re-download */ }
  }
  g.__sponsorLoading ??= download().then((r) => (g.__sponsorRegister = r)).finally(() => { g.__sponsorLoading = undefined; });
  return g.__sponsorLoading;
}

export const registerAgeDays = (meta: RegisterMeta) => cacheAgeDays(meta) as number;
