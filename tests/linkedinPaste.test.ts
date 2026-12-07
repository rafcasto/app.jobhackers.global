import { test } from "node:test";
import assert from "node:assert/strict";
import { linkedInOffers, planLinkedInImport } from "../lib/discover/careerops/linkedin/linkedin-import.mjs";

const ALERT = `From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>
Subject: 3 new jobs for "product manager"

Senior Product Manager
Acme Robotics
Toronto, ON
View job: https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=abc%3D%3D

Product Lead, Payments
Beta Pay
Remote
https://www.linkedin.com/jobs/view/product-lead-payments-4098765432

Group PM
Gamma
https://www.linkedin.com/comm/jobs/view/4011111111
`;

test("LinkedIn alert paste: upstream's parser finds each posting, drops tracked ones, reads title / company / location", () => {
  const plan = planLinkedInImport(ALERT, "https://www.linkedin.com/jobs/view/4011111111");
  assert.equal(plan.found, 3);
  assert.deepEqual(plan.added.map((j: { id: string }) => j.id), ["4012345678", "4098765432"]);
  assert.equal(plan.already.length, 1);
  const offers = linkedInOffers(plan.added, ALERT);
  assert.deepEqual(offers[0], { url: "https://www.linkedin.com/jobs/view/4012345678", company: "Acme Robotics", title: "Senior Product Manager", location: "Toronto, ON", source: "linkedin-import" });
  assert.equal(offers[1].company, "Beta Pay");
  assert.equal(offers[1].location, "Remote");
  assert.match(planLinkedInImport("nothing here", "").message, /No LinkedIn jobs found/);
});
