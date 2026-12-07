import { test } from "node:test";
import assert from "node:assert/strict";
import { hasCjk, patchTex, renderLatexCv, texManifest } from "../lib/pdf/latex";
import { TOOL_INSTRUCTIONS } from "../lib/modes/vendored";

test("latex: upstream's builders fill the template; empty sections dropped; escaping before bold; $' stays literal", () => {
  const r = renderLatexCv({
    name: "Jane & Co", contact_line: "SF | 50% remote", email: { url: "jane@x.com", display: "jane@x.com" },
    experience: [{ company: "Acme", role: "Eng", location: "Remote", dates: "2022 - Now", bullets: ["Saved $'s and cut p99 to **120 ms**", "literal \\textbf{x}"] }],
    skills: [{ category: "Languages", items: ["Python", "C++"] }],
  }, { format: "letter" });
  assert.ok(r.tex.includes("letterpaper"));
  assert.ok(r.tex.includes("Jane \\& Co"));
  assert.ok(r.tex.includes("\\textbf{120 ms}"));
  assert.ok(r.tex.includes("Saved \\$'s"), "a replacement pattern never splices the template");
  assert.ok(r.tex.includes("\\textbackslash{}textbf"), "a typed control sequence stays inert");
  assert.ok(!/\\section\{Education\}/.test(r.tex), "an absent section leaves no header");
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(r.tex));
  assert.deepEqual(r.counts, { education: 0, experience: 1, projects: 0, awards: 0, skills: 1, bullets: 2 });
  assert.throws(() => renderLatexCv({ name: "J", education: [{ title: "BSc", org: "MIT" }] }), /Invalid CV payload/);
  const cjk = renderLatexCv({ name: "山田太郎", experience: [{ company: "株式会社", role: "エンジニア", bullets: ["開発"] }] }, { template: "cjk" });
  assert.ok(hasCjk(cjk.tex) && /xeCJK|fontspec/.test(cjk.tex));
});

const JAKE = String.raw`\documentclass{article}
\newcommand{\resumeItem}[1]{\item\small{#1}}
\newcommand{\resumeSubheading}[4]{#1 #2 #3 #4}
\begin{document}
\section{Experience}
\resumeSubheading{Acme}{2022}{Engineer}{Remote}
\begin{itemize}
\resumeItem{Built the billing service}
% \resumeItem{old bullet}
\resumeItem{Ran on-call for 12 services}
\end{itemize}
\end{document}
`;

test("latex-tex: upstream's slot reader and patcher; unknown and stale slots refused", () => {
  const m = texManifest("resume.tex", JAKE);
  assert.equal(m.supported, true);
  assert.equal(m.family, "resumeSubheading");
  assert.equal(m.slots.length, 2, "commented-out and preamble calls never become slots");
  const out = patchTex("resume.tex", JAKE, m.slots, [{ id: m.slots[0].id, text: "Built the billing service in Go & Postgres" }]);
  assert.ok(out.includes("\\resumeItem{Built the billing service in Go \\& Postgres}"));
  assert.ok(out.includes("\\newcommand{\\resumeItem}"), "the preamble is untouched");
  assert.throws(() => patchTex("resume.tex", JAKE, m.slots, [{ id: "nope", text: "x" }]), /Unknown patch ids/);
  assert.throws(() => patchTex("resume.tex", JAKE.replace("Built the", "Wrote the"), m.slots, [{ id: m.slots[0].id, text: "x" }]), /Stale patch slots/);
  assert.equal(texManifest("x.tex", "\\documentclass{article}\\begin{document}Hello\\end{document}").supported, false);
});

test("latex modes: upstream's mode files behind the preface", () => {
  assert.match(TOOL_INSTRUCTIONS.latex, /# Mode: latex — LaTeX\/Overleaf CV Export/);
  assert.match(TOOL_INSTRUCTIONS["latex-tex"], /# Mode: latex-tex/);
});
