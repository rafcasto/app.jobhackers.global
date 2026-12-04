// Tier 1 of reading a posting: the ATS's own public API — the full body, and whether the ATS says it's gone.
// Shared by /api/posting and /api/capture. Null when the URL isn't an ATS posting or the API didn't answer usefully.

import { safeFetchJson } from "./safeFetch";
import { detectPosting, parseAtsPosting, ATS_LABEL } from "../posting/ats";
import { htmlToText } from "../posting/html";
import { capText, type PostingFetch } from "../posting/posting";
import type { Liveness } from "../posting/liveness";

export async function readAtsPosting(url: string): Promise<PostingFetch | null> {
  const ref = detectPosting(url);
  if (!ref) return null;
  const { status, json } = await safeFetchJson(ref.apiUrl);
  if (status === 404 || status === 410) {
    return { url, finalUrl: url, method: "ats", title: "", company: "", location: "", postedAt: null, closesAt: null, text: "", liveness: { result: "closed", code: `http_${status}`, evidence: `${ATS_LABEL[ref.ats]} no longer has this posting` } };
  }
  const posting = status === 200 ? parseAtsPosting(ref, json, htmlToText) : null;
  if (!posting) return null;
  const liveness: Liveness = posting.closed ? { result: "closed", code: "ats_closed", evidence: posting.evidence } : posting.text.length < 200 ? { result: "uncertain", code: "insufficient_content", evidence: "the ATS returned the posting with almost no text" } : { result: "active", code: "ats_listed", evidence: `${ATS_LABEL[ref.ats]} lists it as open` };
  return capText({ url, finalUrl: url, method: "ats", title: posting.title, company: posting.company, location: posting.location, postedAt: posting.postedAt, closesAt: null, text: posting.text, liveness, note: `Read from ${ATS_LABEL[ref.ats]}'s public API.` });
}
