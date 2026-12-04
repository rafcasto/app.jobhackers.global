// The share sheet hands over `url`, `text` and `title` — and which one carries the link differs by browser and app
// (Chrome on Android puts it in `url`; some put "Title https://…" in `text`). One place that finds it.

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/i;

export function sharedUrl(params: { url?: string | null; text?: string | null; title?: string | null }): string | null {
  for (const v of [params.url, params.text, params.title]) {
    if (!v) continue;
    const m = v.trim().match(URL_IN_TEXT);
    if (m) return m[0].replace(/[.,;:!?]+$/, "");
  }
  return null;
}
