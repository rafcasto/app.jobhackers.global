import { test } from "node:test";
import assert from "node:assert/strict";
import { PROVIDERS, PROVIDER_FILES, resolveProvider } from "../lib/discover/careerops/providers-index.mjs";
import { JOB_BOARD_CATALOG, ZERO_CONFIG_BOARDS, jobBoardNames, labelFor, resolveJobBoards, JOB_BOARDS_MAX } from "../lib/discover/jobBoards";
import { toBoardJob } from "../lib/discover/boardJob";

const providerFor = (entry: Record<string, unknown>) => (resolveProvider(entry, PROVIDERS) as { provider?: { id: string } } | null)?.provider?.id ?? null;

test("career-ops' provider layer loads: every vendored provider, unique ids, no local-parser", () => {
  assert.ok(PROVIDERS.size >= 150, `only ${PROVIDERS.size} providers`);
  assert.equal(PROVIDERS.size, PROVIDER_FILES.length);
  assert.equal(PROVIDERS.has("local-parser"), false, "member scripts don't run on a hosted server");
  for (const p of PROVIDERS.values()) assert.equal(typeof p.fetch, "function", p.id);
});

test("careers URLs route to upstream's provider by its own detect()", () => {
  const cases: [string, string | null][] = [
    ["https://job-boards.greenhouse.io/anthropic", "greenhouse"], ["https://jobs.ashbyhq.com/cohere", "ashby"], ["https://jobs.lever.co/spotify", "lever"],
    ["https://templafy.teamtailor.com", "teamtailor"], ["https://channable.recruitee.com", "recruitee"], ["https://acme.bamboohr.com/careers", "bamboohr"],
    ["https://acme.breezy.hr", "breezy"], ["https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", "workday"], ["https://www.example.com/careers", null],
  ];
  for (const [url, id] of cases) assert.equal(providerFor({ name: "x", careers_url: url }), id, url);
});

test("the job-board catalog: the template's boards plus the zero-config providers, each one readable", () => {
  for (const id of ZERO_CONFIG_BOARDS) assert.ok(PROVIDERS.has(id), `${id} is not a vendored provider`);
  assert.ok(JOB_BOARD_CATALOG.some((b) => b.name === "SolidJobs IT"), "template entries kept");
  assert.ok(JOB_BOARD_CATALOG.some((b) => b.provider === "remoteok" && b.name === labelFor("remoteok")));
  assert.equal(new Set(JOB_BOARD_CATALOG.map((b) => b.name.toLowerCase())).size, JOB_BOARD_CATALOG.length, "names are unique");
  for (const b of JOB_BOARD_CATALOG) assert.ok(providerFor(b), `${b.name}: no provider reads it`);
});

test("job boards: the template's enabled boards until saved; names resolve case-insensitively, capped, unknowns kept apart", () => {
  assert.deepEqual(jobBoardNames({}), { names: ["SolidJobs IT"], defaults: true });
  assert.deepEqual(jobBoardNames({ "job-boards": { boards: "" } }), { names: [], defaults: false });
  const r = resolveJobBoards(["remoteok", "Himalayas", "Nope Jobs", "REMOTEOK"]);
  assert.deepEqual(r.entries.map((b) => b.provider), ["remoteok", "himalayas"]);
  assert.deepEqual(r.unknown, ["Nope Jobs"]);
  assert.ok(resolveJobBoards(JOB_BOARD_CATALOG.map((b) => b.name)).entries.length <= JOB_BOARDS_MAX);
});

test("an upstream Job becomes a BoardJob: epoch → date, its own employer kept, junk dropped", () => {
  assert.deepEqual(toBoardJob({ title: " PM ", url: "https://remoteok.com/remote-jobs/1", company: "Urrly", location: "US Only", postedAt: Date.parse("2026-12-01T10:00:00Z") }),
    { id: "https://remoteok.com/remote-jobs/1", title: "PM", url: "https://remoteok.com/remote-jobs/1", location: "US Only", postedAt: "2026-12-01", company: "Urrly" });
  assert.equal(toBoardJob({ title: "", url: "https://x.io" }), null);
  assert.equal(toBoardJob({ title: "PM", url: "/relative" }), null);
  assert.equal(toBoardJob({ title: "PM", url: "https://x.io/1", requisitionId: "R-9" })?.id, "R-9");
});
