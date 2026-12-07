import { test } from "node:test";
import assert from "node:assert/strict";
import { warmIntros } from "../lib/pipeline/warmIntros";
import type { Application, Contact } from "../lib/pipeline/types";

const CSV = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Ana,Lopez,https://www.linkedin.com/in/ana,,Siemens Digital Industries Software,Engineer,14 Mar 2023
Ben,Ng,https://www.linkedin.com/in/ben,,Epic Systems,PM,02 Jan 2019
Cara,Diaz,https://www.linkedin.com/in/cara,cara@x.com,"Globex, Inc.",Recruiter,10 Oct 2024
Dan,Roe,,,,Freelancer,01 Jan 2020
`;
const app = (id: string, company: string): Application => ({ id, company, role: "Engineer", state: "applied", stateAt: "2026-11-01", discoveredAt: "2026-11-01" });

test("linkedin-join.mjs: connections joined to tracker and Portals companies, tiers, phonebook, since, skipped placeholders", () => {
  const apps = [app("a1", "Siemens"), app("a2", "Epic Games"), app("a3", "Stealth Startup")];
  const workbook = { tracked: { companies: "Globex — https://jobs.lever.co/globex" } };
  const contacts: Contact[] = [{ id: "c", name: "Cara Diaz", company: "Globex", type: "recruiter" }];
  const r = warmIntros(CSV, apps, workbook, contacts);
  assert.deepEqual(r.targets.map((t) => [t.company, t.source, t.connections.map((c) => [c.name, c.match])]), [["Siemens", "tracker", [["Ana Lopez", "strong"]]], ["Globex", "portals", [["Cara Diaz", "strong"]]]]);
  assert.equal(r.targets[1].connections[0].alreadyInPhonebook, true);
  assert.equal(r.quality.noCompany, 1);
  assert.ok(r.skipped.some((s) => s.company === "Stealth Startup"));
  assert.match(r.targets[0].secondDegreeSearch, /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=Siemens&network=/);
  const weak = warmIntros(CSV, apps, workbook, contacts, { includeWeak: true });
  assert.ok(weak.targets.some((t) => t.company === "Epic Games" && t.connections[0].match === "weak"), "Epic Systems ~ Epic Games only when weak is asked for");
  assert.equal(warmIntros(CSV, apps, workbook, contacts, { since: 2024 }).targets.map((t) => t.company).join(), "Globex");
  assert.equal(warmIntros(CSV, apps, workbook, contacts, { scope: "tracker" }).targets.map((t) => t.company).join(), "Siemens");
});
