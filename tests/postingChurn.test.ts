import { test } from "node:test";
import assert from "node:assert/strict";
import { companyCardPayload } from "../lib/pipeline/companyHistory";
import { companyCardModel } from "../lib/pipeline/careerops/web/company-history.mjs";
import { titleIdentityKey } from "../lib/pipeline/careerops/web/detect-reposts.mjs";

const s = (url: string, date: string, title = "Senior Backend Engineer", company = "Acme Inc.") => ({ url, company, title, date });

test("posting churn: upstream's repost detector over the member's sightings (detect-reposts.mjs)", () => {
  const churn = (sightings: ReturnType<typeof s>[]) => companyCardPayload([], [], "Acme", "2026-12-07", sightings).card!.postingChurn;
  assert.equal(churn([]).label, "no-scan-data", "no sightings: the check could not run");
  const re = churn([s("https://boards.greenhouse.io/acme/jobs/1", "2026-10-01"), s("https://job-boards.greenhouse.io/acme/jobs/2", "2026-11-05", "Backend Engineer, Senior")]);
  assert.equal(re.label, "reposts-detected", "same board, same title words, new URL, later");
  assert.equal(re.clusters[0].repostCount, 2);
  assert.equal(re.clusters[0].daysSpan, 35);
  assert.equal(churn([s("https://boards.greenhouse.io/acme/jobs/1", "2026-10-01"), s("https://boards.greenhouse.io/acme/jobs/2", "2026-10-01")]).label, "none-detected", "one sweep = parallel openings");
  assert.equal(churn([s("https://boards.greenhouse.io/acme/jobs/1", "2026-10-01"), s("https://www.linkedin.com/jobs/view/9", "2026-10-20")]).label, "none-detected", "another source = a duplicate, not a repost");
  assert.equal(churn([s("https://boards.greenhouse.io/acme/jobs/1", "2026-10-01", "Engineer - Berlin"), s("https://boards.greenhouse.io/acme/jobs/2", "2026-10-20", "Engineer - Munich")]).label, "none-detected", "sibling requisitions");
  assert.notEqual(titleIdentityKey("C++ Developer"), titleIdentityKey("C# Developer"));
  const model = companyCardModel(companyCardPayload([], [], "Acme", "2026-12-07", [s("https://boards.greenhouse.io/acme/jobs/1", "2026-10-01"), s("https://boards.greenhouse.io/acme/jobs/2", "2026-11-05")])) as { churn: { kind: string } | null };
  assert.ok(model.churn && model.churn.kind === "finding");
});
