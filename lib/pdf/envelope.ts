// career-ops' cv-envelope.mjs, the JSON half: the pdf mode emits the render payload between a `<<cv-json …>>` line and a
// `<</cv-json>>` line, and the platform builds the HTML. Fail-closed as upstream: markers only count on a line of their
// own (one backtick each side tolerated), the first closer wins, two envelopes are refused rather than guessed at.

import { normalizePageFormat, type CvPayload, type PageFormat } from "./cvHtml";

export const JSON_OPEN_MARK = "<<cv-json";
export const JSON_CLOSE_MARK = "<</cv-json>>";
const OPENER = /^`?<<cv-json(?:[ \t]+format="([^"\n]*)")?(?:[ \t]+country="([^"\n]*)")?>>`?[ \t]*$/gm;
const CLOSER = /^`?<<\/cv-json>>`?[ \t]*$/m;

export type CvEnvelope = { ok: true; payload: CvPayload; format: PageFormat | null; country: string | null; warnings: string[]; before: string; after: string } | { ok: false; error: string };

/** The envelope contract, as the model is told it (upstream's cvEnvelopeInstruction with the no-profile page-format sentence). */
export const ENVELOPE_INSTRUCTION = `Do NOT save or edit any file. The platform persists your output for you. Instead OUTPUT one JSON object, the modes/pdf.md JSON Input Schema, between two marker lines. The first line contains only the opening marker carrying your chosen page format, \`${JSON_OPEN_MARK} format="a4">>\` or \`${JSON_OPEN_MARK} format="letter">>\`, and nothing else on that line. Choose letter for a US/Canada company, otherwise a4. Then the JSON object alone, with no markdown fence and no HTML, then a final line containing only \`${JSON_CLOSE_MARK}\`. Each marker appears exactly once. The platform builds the HTML from this JSON and runs the same checks as the CLI. Keep experience roles newest-first. Reorder bullets inside a role, never the roles themselves.`;

function stripJsonCodeFence(body: string): string {
  const lines = body.split("\n");
  if (!/^\s*```/.test(lines[0]) || !(lines[0] === "```" || /^\s*```\S+\s*$/.test(lines[0]))) return body;
  let end = lines.length;
  while (end > 1 && !lines[end - 1].trim()) end--;
  return end > 1 && /^\s*```\s*$/.test(lines[end - 1]) ? lines.slice(1, end - 1).join("\n") : body;
}

/** The payload out of the model's full output, plus the prose before and after the envelope (the model's notes). */
export function parseCvEnvelope(text: string): CvEnvelope {
  const normalized = String(text ?? "").replace(/\r\n/g, "\n");
  const openers = [...normalized.matchAll(OPENER)];
  if (openers.length === 0) return { ok: false, error: "The model emitted no CV envelope, so there is no CV to render." };
  if (openers.length > 1) return { ok: false, error: `Found ${openers.length} CV envelopes; refusing to guess which is the real CV.` };
  const opener = openers[0];
  const openAt = opener.index ?? 0;
  const afterOpener = normalized.slice(openAt + opener[0].length);
  const closer = CLOSER.exec(afterOpener);
  if (!closer) return { ok: false, error: "The <<cv-json>> envelope was never closed. The CV output is incomplete." };
  const body = afterOpener.slice(0, closer.index).replace(/^\n/, "").replace(/\n$/, "");
  if (!body.trim()) return { ok: false, error: "The <<cv-json>> envelope was empty. No CV was tailored." };
  const warnings: string[] = [];
  let format: PageFormat | null = null;
  if (opener[1] !== undefined) { format = normalizePageFormat(opener[1]); if (!format) warnings.push(`Unrecognized page format "${opener[1]}"; ignoring it.`); }
  const country = opener[2] === undefined ? null : opener[2].trim() || null;
  const jsonBody = stripJsonCodeFence(body);
  if (jsonBody !== body) warnings.push("The model wrapped the payload in a markdown code fence; the fence was ignored.");
  let payload: unknown;
  try { payload = JSON.parse(jsonBody); } catch { return { ok: false, error: "The <<cv-json>> envelope was not valid JSON, so there is no CV to render." }; }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return { ok: false, error: "The <<cv-json>> envelope must hold one JSON object, so there is no CV to render." };
  return { ok: true, payload: payload as CvPayload, format, country, warnings, before: normalized.slice(0, openAt).trim(), after: afterOpener.slice(closer.index + closer[0].length).trim() };
}
