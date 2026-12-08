import { test } from "node:test";
import assert from "node:assert/strict";
import { isAggregatorUrl } from "../lib/discover/careerops/upstream/url-key.mjs";

test("url-key.mjs reads upstream's aggregator list (data-static/aggregator-domains.txt, embedded), not only the built-in supplement", () => {
  assert.equal(isAggregatorUrl("https://www.zippia.com/job/123"), true, "listed only in the data-static file");
  assert.equal(isAggregatorUrl("https://builtin.com/job/platform-engineer/1"), true);
  assert.equal(isAggregatorUrl("https://boards.greenhouse.io/acme/jobs/1"), false);
});
