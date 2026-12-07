import type { CvPayload, PageFormat } from "../pdf/cvHtml";

/** The CV printed by /api/pdf (career-ops' generate-pdf.mjs as a route), as a PDF blob. */
export async function renderPdf(user: { getIdToken: () => Promise<string> }, payload: CvPayload, format: PageFormat, fileName: string): Promise<Blob> {
  const token = await user.getIdToken();
  const res = await fetch("/api/pdf", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ payload, format, fileName: fileName.replace(/\.pdf$/i, "") }) });
  if (!res.ok) throw new Error((await res.text()) || `The renderer answered ${res.status}.`);
  return res.blob();
}
