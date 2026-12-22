// Tailor CV's submenu (Application kit, step 2): three tools in the order you use them — get the wording, build
// the PDF, fine-tune it (the Studio edits the CV the PDF tab builds, so it comes after). `?tool=` picks one; anything else is the first. The sub-view opens in the page.

export const CV_TOOLS = [
  { key: "tailored", label: "Tailored CV", body: "Your CV reordered for this posting — nothing added." },
  { key: "pdf", label: "CV PDF", body: "The tailored CV in the ATS-clean template, rendered and downloaded." },
  { key: "studio", label: "CV Studio", body: "Fine-tune the PDF's wording bullet by bullet against the posting's keywords." },
] as const;
export type CvToolKey = (typeof CV_TOOLS)[number]["key"];

export function cvTool(param: string | null | undefined): CvToolKey {
  return CV_TOOLS.find((t) => t.key === param)?.key ?? CV_TOOLS[0].key;
}

/** Tailor CV, with one tool open, for one application. */
export const cvHref = (id: string, tool: CvToolKey) => `/apply?id=${encodeURIComponent(id)}&step=cv&tool=${tool}`;
