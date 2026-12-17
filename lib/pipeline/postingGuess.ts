// A posting with no URL (an uploaded or pasted JD — a referral, a recruiter's attachment) has nothing fetched to name
// its row. Until the evaluation's Machine Summary names it, the row takes what the JD's own opening says: a labelled
// line ("Job title: …", "Company: …"), or a first line shaped like "Role — Company" / "Role at Company" — the shape
// the fetch writes. Pure; empty strings when nothing reads as a name.

const MAX = 120;
const LABEL_ROLE = /^(?:job\s*title|title|role|position|vacancy)\s*[:：\-–—]\s*(.+)$/i;
const LABEL_COMPANY = /^(?:company|employer|organi[sz]ation|client|hiring\s+company)\s*[:：\-–—]\s*(.+)$/i;
const SPLIT = /\s+(?:—|–|\||@|at)\s+/i;

const clean = (s: string) => s.replace(/^#+\s*/, "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim();
const fits = (s: string) => s.length > 1 && s.length <= MAX && !/[.!?]$/.test(s);

export function guessPosting(jd: string): { company: string; role: string } {
  const lines = jd.split(/\r?\n/).map(clean).filter(Boolean).slice(0, 20);
  let role = "", company = "";
  for (const l of lines) {
    const r = !role && l.match(LABEL_ROLE)?.[1]?.trim();
    if (r && fits(r)) role = r;
    const c = !company && l.match(LABEL_COMPANY)?.[1]?.trim();
    if (c && fits(c)) company = c;
  }
  const first = lines[0] ?? "";
  if (first && !LABEL_ROLE.test(first) && !LABEL_COMPANY.test(first)) {
    const [a, b] = first.split(SPLIT, 2).map((s) => s?.trim() ?? "");
    if (b && fits(a) && fits(b)) { role ||= a; company ||= b; }
    else if (!role && fits(first) && first.split(" ").length <= 10) role = first;
  }
  return { company, role };
}
