import { writeBatch, doc, type Firestore } from "firebase/firestore";
import { addDays, todayISO } from "./cadence";
import type { Application, Contact, StatusEvent, Touch } from "./types";
import type { ApplicationState, ContactType, RejectPattern } from "./stages";

// Sample data so the Pipeline has something to show on day one — a search shaped like
// Tiago's (selective: most of it skipped, a handful applied, one offer). Written once,
// deletable from Settings. Every date is relative to today so the alarms are live.

type Row = { company: string; role: string; industry: string; score: number | null; state: ApplicationState; daysAgo: number; appliedDaysAgo?: number; pattern?: RejectPattern; source?: string };

const ROWS: Row[] = [
  { company: "Anthropic", role: "Head of Applied AI", industry: "AI infrastructure", score: 4.7, state: "interview", daysAgo: 31, appliedDaysAgo: 24, source: "careers page" },
  { company: "Xero", role: "Principal Product Manager, AI", industry: "Fintech SaaS", score: 4.4, state: "responded", daysAgo: 19, appliedDaysAgo: 14, source: "Seek" },
  { company: "Canva", role: "Group Product Manager, ML Platform", industry: "Design SaaS", score: 4.2, state: "applied", daysAgo: 12, appliedDaysAgo: 9, source: "LinkedIn" },
  { company: "Atlassian", role: "Senior PM, Intelligence", industry: "Collaboration SaaS", score: 4.1, state: "applied", daysAgo: 6, appliedDaysAgo: 3, source: "referral" },
  { company: "Culture Amp", role: "Lead PM, People Science", industry: "HR tech", score: 4.0, state: "evaluated", daysAgo: 2 },
  { company: "Rocket Lab", role: "Director of Data", industry: "Aerospace", score: 3.6, state: "evaluated", daysAgo: 4 },
  { company: "Sharesies", role: "Head of Product", industry: "Fintech", score: 3.3, state: "discarded", daysAgo: 22, pattern: "comp" },
  { company: "Halter", role: "VP Engineering", industry: "Agritech", score: 2.9, state: "skip", daysAgo: 8, pattern: "off-archetype" },
  { company: "Vend (Lightspeed)", role: "Staff Product Manager", industry: "Retail SaaS", score: 2.7, state: "skip", daysAgo: 15, pattern: "level" },
  { company: "Fergus", role: "Product Lead", industry: "Trades SaaS", score: 2.5, state: "skip", daysAgo: 16, pattern: "comp" },
  { company: "Pushpay", role: "Senior Product Manager", industry: "Payments", score: 2.4, state: "skip", daysAgo: 17, pattern: "soft" },
  { company: "Serko", role: "Head of AI Products", industry: "Travel tech", score: 3.9, state: "rejected", daysAgo: 40, appliedDaysAgo: 35, pattern: "level" },
  { company: "Datacom", role: "Principal Consultant, AI", industry: "IT services", score: 2.2, state: "skip", daysAgo: 20, pattern: "off-archetype" },
  { company: "Trade Me", role: "Product Director, Marketplace", industry: "Marketplace", score: 3.1, state: "skip", daysAgo: 25, pattern: "red-flags" },
  { company: "Les Mills", role: "Digital Product Lead", industry: "Fitness", score: 2.0, state: "skip", daysAgo: 27, pattern: "off-archetype" },
  { company: "Spark NZ", role: "Tribe Lead, Data & AI", industry: "Telco", score: 3.4, state: "skip", daysAgo: 28, pattern: "red-flags" },
  { company: "Kami", role: "Head of Product", industry: "EdTech", score: 2.8, state: "skip", daysAgo: 29, pattern: "soft" },
  { company: "Auror", role: "Senior Product Manager", industry: "Retail security", score: 3.0, state: "skip", daysAgo: 30, pattern: "level" },
  { company: "Partly", role: "Product Lead", industry: "Automotive data", score: 2.6, state: "skip", daysAgo: 33, pattern: "off-archetype" },
  { company: "Tracksuit", role: "Head of Growth", industry: "Brand analytics", score: 1.9, state: "skip", daysAgo: 34, pattern: "off-archetype" },
  { company: "Crimson Education", role: "VP Product", industry: "EdTech", score: 2.3, state: "skip", daysAgo: 36, pattern: "red-flags" },
  { company: "Dawn Aerospace", role: "Software Lead", industry: "Aerospace", score: 1.7, state: "skip", daysAgo: 37, pattern: "off-archetype" },
  { company: "Hnry", role: "Senior PM", industry: "Fintech", score: 2.1, state: "skip", daysAgo: 38, pattern: "comp" },
  { company: "Parkable", role: "Head of Product", industry: "Mobility", score: 2.4, state: "skip", daysAgo: 39, pattern: "soft" },
  { company: "Soul Machines", role: "Director of Product, Avatars", industry: "AI", score: 3.5, state: "skip", daysAgo: 41, pattern: "red-flags" },
  { company: "Ezyvet (IDEXX)", role: "Product Manager", industry: "Vet SaaS", score: 1.8, state: "skip", daysAgo: 42, pattern: "level" },
  { company: "Humanitix", role: "Head of Data", industry: "Ticketing", score: 2.2, state: "skip", daysAgo: 43, pattern: "comp" },
  { company: "Mint Innovation", role: "Chief Product Officer", industry: "Cleantech", score: 2.6, state: "skip", daysAgo: 44, pattern: "level" },
];

const CONTACTS: { name: string; company: string; type: ContactType; title: string; touches: { daysAgo: number; direction: "in" | "out"; kind: Touch["kind"]; body?: string; replyType?: Touch["replyType"] }[] }[] = [
  { name: "Priya Natarajan", company: "Anthropic", type: "hiring-manager", title: "Director, Applied AI", touches: [
    { daysAgo: 23, direction: "out", kind: "outreach", body: "Hi Priya — I applied for Head of Applied AI yesterday. Three years shipping LLM evals into regulated banks; happy to share the eval harness we open-sourced if useful." },
    { daysAgo: 20, direction: "in", kind: "reply", replyType: "Interview", body: "Thanks for reaching out — the team would love to talk. Our recruiter will be in touch to set up a first conversation." },
    { daysAgo: 19, direction: "out", kind: "followup", body: "Great — looking forward to it." },
    { daysAgo: 2, direction: "out", kind: "thankyou", body: "Thank you for yesterday. The point about eval drift stuck with me — I've written up how we handled it and attached it." },
  ] },
  { name: "Tom Whitaker", company: "Xero", type: "recruiter", title: "Senior Talent Partner", touches: [
    { daysAgo: 13, direction: "out", kind: "outreach", body: "Hi Tom — applied for the Principal PM, AI role today. I meet the three hard requirements (B2B SaaS, ML products in market, ANZ). Keen to talk." },
    { daysAgo: 9, direction: "in", kind: "reply", replyType: "Responded", body: "Hi — thanks, we've received your application and the hiring manager is reviewing this week." },
  ] },
  { name: "Mei Lin", company: "Canva", type: "hiring-manager", title: "Head of ML Platform", touches: [
    { daysAgo: 9, direction: "out", kind: "outreach", body: "Hi Mei — applied for GPM, ML Platform. The platform-as-product problem you described in your talk is the one I've spent the last two years on." },
  ] },
  { name: "Daniel Okafor", company: "Atlassian", type: "internal-referral", title: "Principal Engineer", touches: [
    { daysAgo: 3, direction: "out", kind: "outreach", body: "Dan — thanks for the referral. Applied today; let me know if there's anything I should know about the team." },
  ] },
  { name: "Sarah Keane", company: "Culture Amp", type: "peer", title: "Lead Product Manager", touches: [] },
  { name: "Recruiting team", company: "Serko", type: "recruiter", title: "Talent", touches: [
    { daysAgo: 34, direction: "out", kind: "outreach" }, { daysAgo: 27, direction: "out", kind: "followup" }, { daysAgo: 20, direction: "out", kind: "followup" },
    { daysAgo: 12, direction: "in", kind: "reply", replyType: "Rejected", body: "Thank you for your interest. We have decided to progress with candidates whose experience more closely matches the level of the role." },
  ] },
];

export async function writeSampleData(db: Firestore, uid: string) {
  const today = todayISO();
  const batch = writeBatch(db);
  const appIds = new Map<string, string>();
  let n = 0;
  for (const r of ROWS) {
    const ref = doc(db, "users", uid, "applications", `sample-${n++}`);
    appIds.set(r.company, ref.id);
    const discoveredAt = addDays(today, -r.daysAgo);
    const appliedAt = r.appliedDaysAgo !== undefined ? addDays(today, -r.appliedDaysAgo) : null;
    const app: Omit<Application, "id"> = {
      company: r.company, role: r.role, industry: r.industry, source: r.source ?? "scan", score: r.score, state: r.state,
      stateAt: stateAtFor(r, today), discoveredAt, appliedAt, rejectPattern: r.pattern ?? null, notes: "", createdAt: Date.now() - r.daysAgo * 86_400_000, updatedAt: Date.now(),
    };
    batch.set(ref, { ...app, sample: true });
    // The ledger: discovered → evaluated → (applied → responded → interview …) as the row's history.
    const events: Omit<StatusEvent, "id">[] = [];
    const push = (from: ApplicationState | null, to: ApplicationState, at: string) => events.push({ applicationId: ref.id, from, to, at, source: "web", createdAt: Date.now() - (events.length ? 0 : 1) });
    push(null, "discovered", discoveredAt);
    if (r.score !== null) push("discovered", "evaluated", addDays(discoveredAt, 1));
    if (appliedAt) push("evaluated", "applied", appliedAt);
    if (r.state === "responded" || r.state === "interview") push("applied", "responded", addDays(appliedAt!, r.company === "Anthropic" ? 4 : 5));
    if (r.state === "interview") push("responded", "interview", addDays(appliedAt!, 11));
    if (r.state === "rejected") push("applied", "rejected", addDays(appliedAt!, 23));
    if (r.state === "skip") push("evaluated", "skip", addDays(discoveredAt, 1));
    if (r.state === "discarded") push("evaluated", "discarded", addDays(discoveredAt, 3));
    events.forEach((e, i) => batch.set(doc(db, "users", uid, "statusEvents", `sample-${ref.id}-${i}`), { ...e, createdAt: Date.now() + i, sample: true }));
  }
  let c = 0;
  for (const k of CONTACTS) {
    const ref = doc(db, "users", uid, "contacts", `sample-c${c++}`);
    const contact: Omit<Contact, "id"> = { name: k.name, company: k.company, type: k.type, title: k.title, applicationId: appIds.get(k.company) ?? null, createdAt: Date.now() - 40 * 86_400_000 + c };
    batch.set(ref, { ...contact, sample: true });
    k.touches.forEach((t, i) => {
      const touch: Omit<Touch, "id"> = { contactId: ref.id, applicationId: appIds.get(k.company) ?? null, direction: t.direction, kind: t.kind, at: addDays(today, -t.daysAgo), body: t.body ?? "", replyType: t.replyType ?? null, accepted: t.direction === "in" ? true : undefined, createdAt: Date.now() - t.daysAgo * 86_400_000 + i };
      batch.set(doc(db, "users", uid, "touches", `sample-${ref.id}-${i}`), { ...touch, sample: true });
    });
  }
  await batch.commit();
}

function stateAtFor(r: Row, today: string): string {
  const d = addDays(today, -r.daysAgo);
  const applied = r.appliedDaysAgo !== undefined ? addDays(today, -r.appliedDaysAgo) : null;
  switch (r.state) {
    case "interview": return addDays(applied!, 11);
    case "responded": return addDays(applied!, 5);
    case "applied": return applied!;
    case "rejected": return addDays(applied!, 23);
    case "skip": case "evaluated": return addDays(d, 1);
    case "discarded": return addDays(d, 3);
    default: return d;
  }
}

export async function deleteSampleData(db: Firestore, uid: string, ids: { applications: string[]; statusEvents: string[]; contacts: string[]; touches: string[] }) {
  const batch = writeBatch(db);
  ids.applications.forEach((id) => batch.delete(doc(db, "users", uid, "applications", id)));
  ids.statusEvents.forEach((id) => batch.delete(doc(db, "users", uid, "statusEvents", id)));
  ids.contacts.forEach((id) => batch.delete(doc(db, "users", uid, "contacts", id)));
  ids.touches.forEach((id) => batch.delete(doc(db, "users", uid, "touches", id)));
  await batch.commit();
}
