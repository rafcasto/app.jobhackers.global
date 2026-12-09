// Which side of a message is one of the member's people: a saved contact's address (either direction) or, inbound only,
// anyone at a watched company domain who isn't a no-reply robot. Pure — tested in tests/mailDomains.test.ts.

/** Match a message's other side against the targets. Shared by every provider. */
export function matchTargets(direction: "in" | "out", from: string, recipients: string[], t: { addresses: Set<string>; domains: Set<string> }, me: string): { counterpart: string[]; byDomain?: string } | null {
  if (direction === "out") { const c = recipients.filter((a) => t.addresses.has(a)); return c.length ? { counterpart: c } : null; }
  if (!from || from === me) return null;
  if (t.addresses.has(from)) return { counterpart: [from] };
  const host = from.split("@")[1] ?? "";
  const d = [...t.domains].find((x) => host === x || host.endsWith(`.${x}`));
  return d && !/no-?reply|donotreply|notifications?@|mailer-daemon|postmaster/i.test(from) ? { counterpart: [from], byDomain: d } : null;
}
