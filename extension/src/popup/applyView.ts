// "Fill form": the role the Application kit named, the form on this tab, and the answers drafted for it. The member
// reads every answer before anything is typed, and the form is theirs to submit. What needs them comes first and reads
// loudest; what was drafted from their CV sits quieter underneath.

import { ext } from "../shared/browser";
import type { ApplyAnswer, ApplyField, ApplySession, ApplyTarget } from "../../../lib/extension/contract";
import { CONSENT_RE } from "../../../lib/apply/careerops/consent.generated";
import { isResumeLabel } from "../../../lib/apply/careerops/resume-label.mjs";
import { APPLY_ATTACH_CV } from "../../../lib/extension/contract";
import { $, esc, hostOf, rowPath, send } from "./shared";

const pulse = (text: string) => `<p class="pulse">${esc(text)}</p>`;
const who = (t: ApplyTarget) => `<p class="eyebrow">Application kit</p><h1>${esc(t.company || "This role")}</h1>${t.role ? `<p class="muted">${esc(t.role)}</p>` : ""}`;

async function tabId(): Promise<number | null> { const [tab] = await ext.tabs.query({ active: true, currentWindow: true }); return tab?.id ?? null; }

export async function renderApplyView(main: HTMLElement, onLeave: () => void): Promise<void> {
  const id = await tabId();
  if (id === null) { main.innerHTML = `<p class="muted">No page to read.</p>`; return; }
  const st = await send({ type: "apply-state", tabId: id });
  if (!st.ok) { main.innerHTML = `<p class="error">${esc(st.error)}</p>`; return; }
  const { pending, session } = st.value;
  if (!pending) { main.innerHTML = `<div class="card"><h1>Fill an application form</h1><p class="muted">Start in JobHackers: Application kit › Fill &amp; submit › Fill the form for me. It names the role and opens the posting.</p></div>`; return; }
  if (session) return session.result ? renderDone(main, id, session, onLeave) : renderReview(main, id, session, onLeave);
  renderStart(main, id, pending, onLeave);
}

function renderStart(main: HTMLElement, id: number, target: ApplyTarget, onLeave: () => void, note = "") {
  main.innerHTML = `<div class="card">${who(target)}
    <ol class="steps"><li>Open the application form on this tab.</li><li>I read its fields and draft an answer for each from your CV.</li><li>You check them, I type them in. <strong>You submit.</strong></li></ol>
    ${note}
    <div class="actions"><button id="read" class="primary">Read this form</button></div>
    <p class="muted small"><a id="other" href="#">Not filling a form right now</a></p></div>`;
  $("read").addEventListener("click", () => void read(main, id, target, onLeave));
  $("other").addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "apply-clear" }); onLeave(); });
}

async function read(main: HTMLElement, id: number, target: ApplyTarget, onLeave: () => void) {
  main.innerHTML = `<div class="card">${who(target)}${pulse("Reading the form and drafting your answers. About a minute; keep this open.")}</div>`;
  const r = await send({ type: "apply-read", tabId: id });
  if (!r.ok) return renderStart(main, id, target, onLeave, `<p class="error">${esc(r.error)}</p>`);
  if (r.value.kind === "session") return renderReview(main, id, r.value.session, onLeave);
  if (r.value.kind === "none") return renderStart(main, id, target, onLeave, `<p class="notice">${esc(r.value.reason)}</p>`);
  const origins = r.value.origins;
  main.innerHTML = `<div class="card">${who(target)}
    <p>The form sits in a frame from <strong>${esc(origins.map(hostOf).join(", "))}</strong>. Allow reading it, then I read the form.</p>
    <div class="actions"><button id="allow" class="primary">Allow and read</button></div><p id="allow-note" class="muted small"></p></div>`;
  $("allow").addEventListener("click", async () => {
    // Called inside the click, as the browser requires.
    const granted = await ext.permissions.request({ origins: origins.map((o) => `${o}/*`) }).catch(() => false);
    if (!granted) { $("allow-note").textContent = "No access given. Open the form in its own tab instead, then click the icon."; return; }
    void read(main, id, target, onLeave);
  });
}

/** The control a field is answered with in the popup. Choices are the form's own; nothing else can be picked. */
function control(f: ApplyField, a: ApplyAnswer | undefined, cvPdf: boolean): string {
  const v = a?.value ?? "";
  const attrs = `data-f="${esc(f.id)}" aria-label="${esc(f.label || "Untitled field")}"`;
  if (f.type === "file" && isResumeLabel(f.label)) return cvPdf
    ? `<select ${attrs}><option value="${APPLY_ATTACH_CV}"${v === APPLY_ATTACH_CV ? " selected" : ""}>Attach this role's CV PDF</option><option value=""${v === APPLY_ATTACH_CV ? "" : " selected"}>I'll attach a file myself</option></select>`
    : `<p class="hand">Attach it yourself on the page.</p><p class="hint">No CV PDF on this role yet. Build it in the Application kit (Tailor CV › CV PDF) and it attaches here next time.</p>`;
  if (f.type === "file") return `<p class="hand">Attach it yourself on the page.</p>`;
  if (f.type === "checkbox" && CONSENT_RE.test(f.label)) return `<p class="hand">Tick it yourself on the page.</p>`;
  if (f.type === "checkbox" && f.options?.length) { const on = new Set(v.split(",").map((x) => x.trim().toLowerCase())); return `<div class="opts" ${attrs} data-kind="boxes">${f.options.map((o) => `<label><input type="checkbox" value="${esc(o)}"${on.has(o.toLowerCase()) ? " checked" : ""}> ${esc(o)}</label>`).join("")}</div>`; }
  if (f.type === "checkbox") return `<select ${attrs}><option value=""${v ? "" : " selected"}>Leave as it is</option><option value="yes"${/^(yes|true|1|on|checked)$/i.test(v) ? " selected" : ""}>Tick</option><option value="no"${/^(no|false|0|off)$/i.test(v) ? " selected" : ""}>Untick</option></select>`;
  if (f.options?.length && !f.combobox) return `<select ${attrs}><option value="">Leave blank</option>${f.options.map((o) => `<option value="${esc(o)}"${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  if (f.type === "textarea" || v.length > 60) return `<textarea ${attrs} rows="${Math.min(8, Math.max(2, Math.ceil(v.length / 44)))}"${f.maxLength ? ` maxlength="${f.maxLength}"` : ""}>${esc(v)}</textarea>`;
  return `<input ${attrs} type="text" value="${esc(v)}"${f.maxLength ? ` maxlength="${f.maxLength}"` : ""}>`;
}

function fieldRow(f: ApplyField, a: ApplyAnswer | undefined, needs: boolean, cvPdf: boolean): string {
  const hint = needs ? a?.reason || (f.type === "file" || (f.type === "checkbox" && CONSENT_RE.test(f.label)) ? "" : "Only you can answer this. Blank stays blank.") : "";
  return `<div class="field${needs ? " needs" : ""}"><p class="label">${esc(f.label || "Untitled field")}${f.required ? ` <span class="req">required</span>` : ""}</p>${control(f, a, cvPdf)}${hint ? `<p class="hint">${esc(hint)}</p>` : ""}</div>`;
}

function renderReview(main: HTMLElement, id: number, s: ApplySession, onLeave: () => void) {
  const mine = (f: ApplyField) => !s.answers[f.id]?.value || s.answers[f.id]?.needs_confirmation;
  const needs = s.fields.filter(mine), drafted = s.fields.filter((f) => !mine(f));
  const count = drafted.length + needs.filter((f) => s.answers[f.id]?.value).length;
  main.innerHTML = `<div class="card">${who(s.target)}
    <p class="muted small">${s.fields.length} fields on ${esc(hostOf(s.url))} · drafted from your ${s.cv === "tailored" ? "tailored CV" : "CV (no tailored CV on this role yet)"}${s.truncated ? " · the draft was cut short, so some fields are missing" : ""}</p></div>
    ${needs.length ? `<section class="group"><h2>Needs you <span class="n">${needs.length}</span></h2>${needs.map((f) => fieldRow(f, s.answers[f.id], true, s.cvPdf)).join("")}</section>` : ""}
    ${drafted.length ? `<section class="group quiet"><h2>Drafted <span class="n">${drafted.length}</span></h2>${drafted.map((f) => fieldRow(f, s.answers[f.id], false, s.cvPdf)).join("")}</section>` : ""}
    <div class="sticky"><button id="fill" class="primary"${count ? "" : " disabled"}>Fill ${count} field${count === 1 ? "" : "s"}</button><span class="muted small">Nothing is submitted. That step is yours.</span></div>
    <p class="muted small"><a id="again" href="#">Read the form again</a> · <a id="other" href="#">Stop</a></p><p id="fill-note" class="small"></p>`;

  // Every edit goes to the background at once: the popup closes the moment the member clicks the page.
  const save = (fieldId: string, value: string) => void send({ type: "apply-edit", tabId: id, fieldId, value });
  main.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input[data-f], textarea[data-f], select[data-f]").forEach((el) => el.addEventListener("change", () => save(el.dataset.f!, el.value)));
  main.querySelectorAll<HTMLElement>('[data-kind="boxes"]').forEach((group) => group.addEventListener("change", () => save(group.dataset.f!, Array.from(group.querySelectorAll<HTMLInputElement>("input:checked")).map((b) => b.value).join(", "))));
  $("again").addEventListener("click", (e) => { e.preventDefault(); void read(main, id, s.target, onLeave); });
  $("other").addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "apply-clear" }); onLeave(); });
  $("fill").addEventListener("click", async () => {
    // A field still focused has not fired change yet: blur it so its edit is saved before the fill reads the answers.
    (document.activeElement as HTMLElement | null)?.blur?.();
    ($("fill") as HTMLButtonElement).disabled = true; $("fill").textContent = "Filling…";
    const r = await send({ type: "apply-fill", tabId: id });
    if (!r.ok) { ($("fill") as HTMLButtonElement).disabled = false; $("fill").textContent = "Try again"; $("fill-note").innerHTML = `<span class="error">${esc(r.error)}</span>`; return; }
    renderDone(main, id, r.value, onLeave);
  });
}

function renderDone(main: HTMLElement, id: number, s: ApplySession, onLeave: () => void) {
  const res = s.result!;
  const landed = res.steps.filter((x) => x.ok).length;
  const missed = res.steps.filter((x) => !x.ok);
  const label = (fid: string) => s.fields.find((f) => f.id === fid)?.label || "Untitled field";
  const untouched = s.fields.filter((f) => !res.steps.some((x) => x.fieldId === f.id));
  const todo = [
    ...missed.map((x) => `<li><strong>${esc(x.label || "Untitled field")}</strong>${x.note ? ` <span class="muted">${esc(x.note)}</span>` : ""}</li>`),
    ...res.blanked.map((fid) => `<li><strong>${esc(label(fid))}</strong> <span class="muted">Not in your profile, so it wasn't typed. Answer it yourself.</span></li>`),
    ...untouched.filter((f) => !res.blanked.includes(f.id)).map((f) => `<li><strong>${esc(f.label || "Untitled field")}</strong> <span class="muted">${f.type === "file" ? "Attach the file." : "Left blank for you."}</span></li>`),
  ];
  main.innerHTML = `<div class="card">${who(s.target)}
    <p class="result"><span class="big">${landed}</span> of ${s.fields.length} fields filled.</p>
    ${res.navigated ? `<p class="error">The page moved while filling. Check that nothing was sent before you go on.</p>` : ""}
    <p><strong>Now read the form on the page, then press Submit yourself.</strong></p></div>
    ${todo.length ? `<section class="group"><h2>Still yours <span class="n">${todo.length}</span></h2><ul class="todo">${todo.join("")}</ul></section>` : ""}
    <div class="actions"><button id="applied" class="primary">I submitted it</button><button id="review">Back to the answers</button></div>
    <p class="muted small">"I submitted it" opens the role in JobHackers, where you mark it applied.</p>`;
  $("applied").addEventListener("click", async () => { await send({ type: "apply-clear" }); await send({ type: "open", path: `${rowPath(s.target.applicationId)}/apply` }); window.close(); });
  $("review").addEventListener("click", () => { const { result: _result, ...rest } = s; void _result; renderReview(main, id, rest, onLeave); });
}
