// career-ops' remaining modes as "Career tools": one input, one Markdown answer, career-ops' own mode text behind a
// preface (lib/modes/vendored.ts → TOOL_INSTRUCTIONS). Browser-safe: labels and inputs only, no mode text.
// General tools run on /tools; application tools run on an application's Kit section with its posting and report.

export interface ToolDef {
  id: string;
  /** career-ops' mode name. */
  mode: string;
  label: string;
  description: string;
  scope: "general" | "application";
  input?: { label: string; placeholder: string; required?: boolean };
  /** A conversation (career-ops' interview): the mode asks one question at a time and the member answers. */
  conversation?: boolean;
}

export const TOOLS: readonly ToolDef[] = [
  { id: "titles", mode: "titles", label: "Adjacent job titles", scope: "general", description: "Titles your CV qualifies you for that you haven't named — to widen the search.",
    input: { label: "Anything to steer it (optional)", placeholder: "e.g. stay in fintech; no people management" } },
  { id: "upskill", mode: "upskill", label: "Skill gaps across your pipeline", scope: "general", description: "What keeps costing you roles, read across your evaluated reports, and a plan to close it." },
  { id: "training", mode: "training", label: "Evaluate a course or certification", scope: "general", description: "Is this course worth your time for the roles you target?",
    input: { label: "The course", placeholder: "Paste the course page or its name, provider, length and price.", required: true } },
  { id: "project", mode: "project", label: "Evaluate a portfolio project", scope: "general", description: "Would this project move your candidacy, and how to scope it?",
    input: { label: "The project idea", placeholder: "Describe the project.", required: true } },
  { id: "add", mode: "add", label: "Add a project, paper or role to your CV", scope: "general", description: "A cv.md entry drafted from what you tell it — you confirm and paste it in.",
    input: { label: "What to add", placeholder: "Describe the project, paper or role: what, when, your part, the result.", required: true } },
  { id: "expand", mode: "expand", label: "Find competencies missing from your CV", scope: "general", description: "Skills your work shows but your CV doesn't say — proposals you confirm.",
    input: { label: "Context (optional)", placeholder: "Recent work, side projects, things you suspect are missing." } },
  { id: "master-profile", mode: "master-profile", label: "Master career profile review", scope: "general", description: "A source-backed review of your profile — what's stated, what's missing, what conflicts.",
    input: { label: "Sources (optional)", placeholder: "Paste anything to check your profile against: an old CV, a bio, a performance review." } },
  { id: "proposal", mode: "proposal", label: "Freelance proposal", scope: "general", description: "An Upwork-style proposal draft for a gig post. Nothing is submitted.",
    input: { label: "The job post", placeholder: "Paste the gig post.", required: true } },
  { id: "gambit", mode: "gambit", label: "Create-a-role pitch", scope: "general", description: "Pitch a role a company hasn't posted. Add it to Triage; it becomes Speculative once you send it.",
    input: { label: "Company and idea", placeholder: "Company, what you'd do for them, who you'd write to, and why now.", required: true } },
  { id: "interview", mode: "interview", label: "Interview me for my CV", scope: "general", conversation: true, description: "One question at a time about your targets, achievements and metrics — then the exact changes to your CV and profile, for you to approve and paste in." },
  { id: "eu-swe", mode: "eu-swe", label: "EU software-engineering calibration", scope: "general", description: "Advisory calibration for a European software-engineering application.",
    input: { label: "The posting", placeholder: "Paste the posting.", required: true } },
  { id: "ideas", mode: "ideas", label: "Ideas to close this posting's gaps", scope: "application", description: "Projects and certifications aimed at the gaps the evaluation found." },
  { id: "hm-audit", mode: "pdf/hm-audit", label: "Hiring-manager read of the tailored CV", scope: "application", description: "How the hiring manager will read your tailored CV for this role, and what to fix." },
  { id: "ats", mode: "ats", label: "ATS check of the tailored CV", scope: "application", description: "Will an applicant tracking system parse your tailored CV? Issues, with fixes." },
];

export const findTool = (id: string) => TOOLS.find((t) => t.id === id);
