// robots.txt, RFC 9309, the part a reader needs: groups by user-agent, Allow/Disallow with the longest
// match winning and Allow winning a tie, `*` and `$` in paths. Pure — no fetching.

export interface RobotsGroup { agents: string[]; rules: { allow: boolean; path: string }[] }

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" || key === "disallow") current.rules.push({ allow: key === "allow", path: value });
  }
  return groups;
}

/** The group for our agent (a token match on the product name), else the `*` group, else none. */
export function groupFor(groups: RobotsGroup[], agent: string): RobotsGroup | null {
  const a = agent.toLowerCase();
  return groups.find((g) => g.agents.some((x) => x !== "*" && (a.includes(x) || x.includes(a)))) ?? groups.find((g) => g.agents.includes("*")) ?? null;
}

function pathMatches(rule: string, path: string): boolean {
  if (rule === "") return false;
  const re = new RegExp("^" + rule.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/\\\$$/, "$"));
  return re.test(path);
}

export function robotsAllows(groups: RobotsGroup[], agent: string, path: string): { allowed: boolean; rule: string | null } {
  const g = groupFor(groups, agent);
  if (!g) return { allowed: true, rule: null };
  let best: { allow: boolean; path: string } | null = null;
  for (const r of g.rules) {
    if (!pathMatches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow && !best.allow)) best = r;
  }
  if (!best) return { allowed: true, rule: null };
  return { allowed: best.allow, rule: `${best.allow ? "Allow" : "Disallow"}: ${best.path}` };
}
