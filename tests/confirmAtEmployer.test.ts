import { test } from "node:test";
import assert from "node:assert/strict";
import { stringify } from "yaml";
import { confirmAtEmployer, knownBoards, probeCandidates } from "../lib/discover/careerops/upstream/confirm-at-employer.mjs";

const board = async (url: string) => (url.startsWith("https://job-boards.greenhouse.io/acme") ? [{ title: "Senior Data Analyst (m/w/d)", url: "https://job-boards.greenhouse.io/acme/jobs/1" }, { title: "Product Designer", url: "https://job-boards.greenhouse.io/acme/jobs/2" }] : null);
const deps = { listBoard: board, checkLiveness: async () => ({ result: "active" }) };

test("confirm-at-employer.mjs: employer URL, found on a known board, board without the role, unidentified, no board", async () => {
  const portalsText = stringify({ tracked_companies: [{ name: "Acme", careers_url: "https://job-boards.greenhouse.io/acme" }] });
  assert.deepEqual(knownBoards("Acme GmbH", { portalsText }), ["https://job-boards.greenhouse.io/acme"]);
  const historyText = "url\tfirst_seen\tportal\ttitle\tcompany\tstatus\nhttps://jobs.lever.co/globex/abc\t2026-11-01\tLever\tEngineer\tGlobex\tadded";
  assert.deepEqual(knownBoards("Globex", { historyText }), ["https://jobs.lever.co/globex"]);

  const found = await confirmAtEmployer({ url: "https://www.zippia.com/acme/1", company: "Acme GmbH", title: "Sr. Data Analyst" }, { ...deps, portalsText });
  assert.deepEqual([found.verdict, found.match, found.employerUrl], ["found", "exact", "https://job-boards.greenhouse.io/acme/jobs/1"]);
  const missing = await confirmAtEmployer({ url: "https://www.zippia.com/acme/2", company: "Acme", title: "Backend Engineer" }, { ...deps, portalsText });
  assert.equal(missing.verdict, "board_without_role");
  assert.equal(missing.near.length, 2);
  assert.equal(missing.complete, true, "a board known from your own data: the absence is established");
  assert.equal((await confirmAtEmployer({ url: "https://job-boards.greenhouse.io/acme/jobs/1", company: "Acme", title: "x" }, deps)).verdict, "employer_url");
  assert.equal((await confirmAtEmployer({ url: "https://www.zippia.com/x/1", company: "Confidential", title: "x" }, deps)).verdict, "unidentified");
  assert.equal((await confirmAtEmployer({ url: "https://www.zippia.com/x/1", company: "Initech", title: "x" }, { ...deps, candidates: () => [] })).verdict, "no_board");
  assert.ok(probeCandidates("Acme GmbH").includes("https://jobs.lever.co/acme"), "slug probing drops the legal form");
});
