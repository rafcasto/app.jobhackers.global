// The one file a member can add to an email (an assessment): what types, how big. The request to /api/mail/send has
// to fit a serverless body (4.5 MB on Vercel) as base64, so the file stays under 3 MB. Shared by the picker and the
// route. Pure.

export const ATTACH_MAX_BYTES = 3 * 1024 * 1024;

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  zip: "application/zip",
};

/** The content type to send a file as, from its extension — or null when it isn't one we attach. */
export function attachmentType(name: string): string | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  return TYPES[ext] ?? null;
}

export const ATTACH_ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(",");

export function fileSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
