// Is the posting still open? career-ops' liveness-core.mjs, the English tier: hard closure phrases that
// beat a visible Apply button, the bot-wall phrases that must never read as closed, and the thin-page
// case that is uncertain rather than expired — because a false "closed" hides a live job for good.

export type LivenessResult = "active" | "closed" | "uncertain";
export interface Liveness { result: LivenessResult; code: string; evidence: string }

export function normalizeForMatch(text: string): string {
  return text.replace(/[‘’ʼ′´`]/g, "'").replace(/[“”″]/g, '"').normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
}

const HARD_EXPIRED: RegExp[] = [
  /job (is )?no longer available/i,
  /\b(?:job|jobs|position|role|posting|opening|vacancy|requisition|req|listing)\b[\s\S]{0,60}?(?<!\b(?:application|form)\s)has been filled\b(?!\s+out)/i,
  /this job has expired/i,
  /job posting has expired/i,
  /no longer accepting applications?\b(?!\s+(?:from\b|via\b|through\b|by\b|using\b|outside\b))/i,
  /this (?:position|role|job) (?:is )?no longer (?:available|open|active|accepting applications|being advertised|exists?|posted|listed|advertised|vacant|hiring)\b/i,
  /this (?:job|role|position)(?: listing)? is closed\b(?!-)/i,
  /job (listing )?not found/i,
  /\bsorry,? this job was removed\b/i,
  /can't view this job because it's not available/i,
  /the page you are looking for doesn.t exist/i,
  /\bthe job you(?:'re| are) (?:looking|searching) for (?:may |might |could )?(?:have |has )?closed\b/i,
  /applications?\s+(?:(?:have|are|is)\s+)?closed(?!\s*\?)/i,
  /(?<!\bbe\s)closed on \d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i,
  /(?<!\bbe\s)closed on (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{1,2}/i,
];
const SOFT_EXPIRED: RegExp[] = [/\bjob expired\b/i];
export const BOT_CHALLENGE: RegExp[] = [
  /just a moment/i, /performing security verification/i, /checking your browser before/i, /verify you are (a |not a )?human/i,
  /enable javascript and cookies to continue/i, /attention required.*cloudflare/i, /\bray id\b/i, /\bcf-ray\b/i, /please complete the security check/i,
];
const LISTING_PAGE: RegExp[] = [/\d+\s+jobs?\s+found/i, /search for jobs page is loaded/i];
const APPLY_CONTROL = /\b(apply now|apply for this (?:job|position|role)|submit (?:your )?application|apply here|apply today|easy apply|i'm interested|start application)\b/i;
const MIN_BODY = 400;

export function classifyLiveness({ status, text, title = "", validThrough = null, atsClosed = false, atsEvidence = "", today = new Date().toISOString().slice(0, 10) }: {
  status: number; text: string; title?: string; validThrough?: string | null; atsClosed?: boolean; atsEvidence?: string; today?: string;
}): Liveness {
  if (atsClosed) return { result: "closed", code: "ats_closed", evidence: atsEvidence || "the ATS reports the posting is closed" };
  if (status === 404 || status === 410) return { result: "closed", code: `http_${status}`, evidence: `the page answered HTTP ${status}` };
  const body = normalizeForMatch(text);
  const head = normalizeForMatch(title);
  if (status === 429) return { result: "uncertain", code: "rate_limited", evidence: "the site rate-limited the request" };
  if (status >= 500) return { result: "uncertain", code: `http_${status}`, evidence: `the site answered HTTP ${status}` };
  if (status === 403 || BOT_CHALLENGE.some((re) => re.test(body) || re.test(head))) return { result: "uncertain", code: "bot_challenge", evidence: "the site put up a verification wall — open it in your browser and paste the text" };
  if (validThrough && validThrough < today) return { result: "closed", code: "valid_through_past", evidence: `the posting's own data says it closed ${validThrough}` };
  for (const re of HARD_EXPIRED) { const m = body.match(re); if (m) return { result: "closed", code: "closure_text", evidence: `the page says “${m[0].trim()}”` }; }
  if (LISTING_PAGE.some((re) => re.test(body))) return { result: "uncertain", code: "listing_page", evidence: "the URL opens a search page, not one posting" };
  if (body.length < MIN_BODY) return { result: "uncertain", code: "insufficient_content", evidence: "the page carries too little text — likely rendered by script; paste the posting instead" };
  const hasApply = APPLY_CONTROL.test(body);
  for (const re of SOFT_EXPIRED) { const m = body.match(re); if (m && !hasApply) return { result: "closed", code: "closure_text_soft", evidence: `the page says “${m[0].trim()}” and shows no way to apply` }; }
  if (hasApply) return { result: "active", code: "apply_control", evidence: "the page shows an apply control" };
  return { result: "uncertain", code: "no_apply_control", evidence: "no closure notice, but no apply control either" };
}
