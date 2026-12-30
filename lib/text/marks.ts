// Finding a text on the screen. While an editor edits in place, each text is drawn between characters that take no room
// and show nothing, and that say which text it is. Only the editor's own window ever has them (lib/text/inPlace.ts).

const DIGITS = "\u2061\u2062\u2063", OPEN = "\u2064", CLOSE = "\u2060";
const MARKS = /[\u2060-\u2064]/g;

export const hasMark = (s: string) => s.includes(OPEN);
export const bare = (s: string) => s.replace(MARKS, "");
export const mark = (n: number, text: string) => `${OPEN}${n.toString(3).replace(/\d/g, (d) => DIGITS[Number(d)])}${OPEN}${bare(text)}${CLOSE}`;

/** Each text in a string, and where it starts and ends. One inside another (a name filled into a sentence) is found too;
 *  one that was cut short ends where the string does. */
export function marksIn(s: string): { n: number; start: number; end: number }[] {
  const out: { n: number; start: number; end: number }[] = [], open: { n: number; start: number }[] = [];
  for (const m of s.matchAll(/\u2064([\u2061-\u2063]+)\u2064|\u2060/g)) {
    if (m[1]) open.push({ n: parseInt([...m[1]].map((c) => DIGITS.indexOf(c)).join(""), 3), start: m.index + m[0].length });
    else { const o = open.pop(); if (o) out.push({ ...o, end: m.index }); }
  }
  for (const o of open) out.push({ ...o, end: s.length });
  return out.filter((o) => o.end > o.start).sort((a, b) => a.start - b.start);
}
