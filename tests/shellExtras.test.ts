import { test } from "node:test";
import assert from "node:assert/strict";
import { paletteItems, rankPalette } from "../lib/shell/careerops/command-palette.mjs";
import { bannerStaysDismissed, setupBannerDismissKey } from "../lib/shell/careerops/setup-banner.mjs";
import { companyInitials, curatedCompanyDomain, monogramHue } from "../lib/shell/careerops/company";
import { companyDomains } from "../lib/shell/careerops/core/company-domains.mjs";
import { resolveLogo } from "../lib/shell/careerops/core/logo-fetch.mjs";
import { extractWhy } from "../lib/pipeline/firstScore";
import { setupMissing } from "../components/pipeline/OnboardingBanner";

test("command palette: pages first when empty, then ranked matches (command-palette.mjs)", () => {
  const items = paletteItems([{ href: "/pipeline", label: "Pipeline" }, { href: "/analytics", label: "Analytics" }], [{ n: "7", company: "Acme Corp", role: "Platform Engineer", status: "Applied", score: "4.2" }]);
  assert.deepEqual(rankPalette(items, "", 50).map((i: { label: string }) => i.label), ["Pipeline", "Analytics"]);
  const hit = rankPalette(items, "acme", 50);
  assert.equal(hit[0].label, "Acme Corp");
  assert.equal(hit[0].tag, "#7");
  assert.equal(rankPalette(items, "#7", 50)[0].label, "Acme Corp");
  assert.equal(rankPalette(items, "platform eng", 50)[0].detail, "Platform Engineer · Applied · 4.2");
});

test("onboarding banner: doctor's missing set off the workbook; dismissal holds until the set changes", () => {
  assert.deepEqual(setupMissing(null).map((i) => i.path), ["cv.md", "config/profile.yml", "modes/_profile.md", "portals.yml"]);
  const w = { "master-cv": { cv: "# CV" }, roles: { role: "PM" }, headline: { headline: "x" }, tracked: { companies: "" } };
  assert.deepEqual(setupMissing(w).map((i) => i.path), []);
  const key = setupBannerDismissKey(["portals.yml", "cv.md"]);
  assert.equal(bannerStaysDismissed(key, ["cv.md", "portals.yml"]), true);
  assert.equal(bannerStaysDismissed(key, ["cv.md"]), false);
});

test("company logos: curated domains, folded guesses, monogram; a failed lookup is never a miss (logo-fetch.mjs)", async () => {
  assert.equal(curatedCompanyDomain("Stripe, Inc."), "stripe.com");
  assert.ok(companyDomains("Telefónica", curatedCompanyDomain).includes("telefonica.com"));
  assert.equal(companyInitials("Acme Corp"), "AC");
  assert.equal(monogramHue("Acme"), monogramHue("acme"));
  const fake = (status: number, size = 1000) => (async () => new Response(new Uint8Array(size), { status })) as unknown as typeof fetch;
  assert.equal((await resolveLogo(["a.com"], fake(200))).kind, "hit");
  assert.equal((await resolveLogo(["a.com"], fake(404))).kind, "miss");
  assert.equal((await resolveLogo(["a.com"], fake(200, 100))).kind, "miss", "Google's placeholder");
  assert.equal((await resolveLogo(["a.com"], fake(429))).kind, "unknown");
});

test("first score: the verdict's lead is the why, else a substantive paragraph", () => {
  assert.equal(extractWhy("# R\n\n## Verdict (lead)\n\nYour platform work at scale maps directly onto their infra rebuild\n\n## Next"), "Your platform work at scale maps directly onto their infra rebuild.");
  assert.match(extractWhy("# R\n\nShort.\n\nYour background in regulated ML deployment is a strong fit for this team's roadmap and hiring bar."), /regulated ML/);
  assert.match(extractWhy(""), /strong match/);
});
