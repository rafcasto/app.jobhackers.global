import { CalendarClock, Check, CircleDashed, Mail, Send } from "lucide-react";

// Pictures of the product for the public home page. The companies, roles and scores are made up, so every caller wraps
// them in aria-hidden. Server-rendered; the only motion is CSS (.lp-* in globals.css).

const CARD = "rounded-xl border border-jh-line bg-white shadow-lp";
const PANEL = "rounded-lg bg-white shadow-lp";
const TAG = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill px-2.5 py-1 font-display text-xs font-semibold";
const GREEN = "bg-rb-green-soft text-rb-green-dark";

function Monogram({ letter, tone = "bg-jh-ink" }: { letter: string; tone?: string }) {
  return <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-md font-display text-base font-bold text-white ${tone}`}>{letter}</span>;
}

/** Grey bars standing in for a line of document text. */
function Bars({ widths }: { widths: string[] }) {
  return <div className="space-y-2">{widths.map((w, i) => <div key={i} className="h-1.5 rounded-pill bg-jh-line" style={{ width: w }} />)}</div>;
}

const FIT = [
  { text: "Led a payments launch across three markets", met: true },
  { text: "Eight years in B2B product", met: true },
  { text: "Remote, inside your salary range", met: true },
  { text: "Gap to address: no healthcare background", met: false },
];

/** Hero: the scored role in front, its CV and the reply it earned fanned out behind. */
export function HeroCards() {
  return (
    <div className="relative mx-auto min-h-[380px] max-w-[1100px]">
      <div className="absolute left-0 top-12 hidden w-[320px] -rotate-6 xl:block">
        <div className={`lp-rise p-6 text-left ${CARD}`} style={{ "--i": 1 } as React.CSSProperties}>
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-sm font-semibold text-jh-ink">Tailored CV</p>
            <span className={`${TAG} bg-jh-mist text-jh-body`}>Ready to review</span>
          </div>
          <div className="mt-5 space-y-5 border-t border-jh-line pt-5">
            <Bars widths={["45%", "70%"]} />
            <Bars widths={["100%", "92%", "96%"]} />
            <p className="rounded-xs bg-jh-red-soft px-2 py-1.5 text-xs text-jh-ink">Launched payments in three markets</p>
            <Bars widths={["98%", "84%", "60%"]} />
          </div>
        </div>
      </div>

      <div className="absolute right-0 top-12 hidden w-[350px] rotate-6 xl:block">
        <div className={`lp-rise py-6 pl-10 pr-6 text-left ${CARD}`} style={{ "--i": 2 } as React.CSSProperties}>
          <div className="flex items-center justify-end">
            <span className={`${TAG} ${GREEN}`}><Mail size={12} /> Interview invite</span>
          </div>
          <p className="mt-5 border-t border-jh-line pt-5 font-display text-sm font-semibold text-jh-ink">Re: Senior Product Manager</p>
          <p className="mt-2 text-sm leading-relaxed text-jh-body">Thanks for the note. Your payments launch is close to what we are planning. Are you free on Tuesday at 10:00?</p>
          <p className="mt-5 flex items-center gap-2 rounded-sm bg-jh-mist px-3 py-2.5 text-xs text-jh-body"><CalendarClock size={14} /> Prep notes ready for Tuesday</p>
        </div>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[420px]">
        <div className={`lp-rise p-6 text-left ${CARD}`}>
          <div className="flex items-center gap-3">
            <Monogram letter="N" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-base font-semibold text-jh-ink">Senior Product Manager</p>
              <p className="text-label text-jh-mute">Northwind Labs · Remote</p>
            </div>
            <div className="text-right">
              <p className="font-display text-2xl font-bold leading-none tabular-nums text-jh-ink">4.6</p>
              <p className="mt-1 text-xs text-jh-mute">out of 5</p>
            </div>
          </div>
          <div className="mt-5 rounded-md bg-jh-mist p-4">
            <p className="font-display text-sm font-semibold text-jh-ink">Why it fits you</p>
            <ul className="mt-3 space-y-2.5">
              {FIT.map((f) => (
                <li key={f.text} className="flex items-start gap-2 text-sm text-jh-body">
                  {f.met ? <Check size={16} className="mt-0.5 shrink-0 text-rb-green-dark" /> : <CircleDashed size={16} className="mt-0.5 shrink-0 text-jh-mute" />}
                  {f.text}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-label text-jh-mute">Worth a real application</span>
            <span className={`${TAG} ${GREEN}`}><Check size={12} /> Strong fit</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const ROLES = [
  { role: "Senior Product Manager", where: "Northwind Labs · Remote", score: "4.6", letter: "N", tone: "bg-jh-ink" },
  { role: "Product Lead, Payments", where: "Halden Bank · London", score: "4.3", letter: "H", tone: "bg-jh-red-hover" },
  { role: "Group Product Manager", where: "Orbit Health · Berlin", score: "4.1", letter: "O", tone: "bg-jh-body" },
  { role: "Product Owner", where: "Castell Retail · Hybrid", score: "3.4", letter: "C", tone: "bg-jh-mute" },
];

export function RolesVisual() {
  return (
    <ul className="space-y-3">
      {ROLES.map((r) => (
        <li key={r.role} className="flex items-center gap-3 rounded-lg border border-jh-line bg-white p-3.5 shadow-jh-2">
          <Monogram letter={r.letter} tone={r.tone} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-jh-ink">{r.role}</p>
            <p className="truncate text-xs text-jh-mute">{r.where}</p>
          </div>
          <span className={`font-display text-lg font-bold tabular-nums ${Number(r.score) >= 4 ? "text-jh-ink" : "text-jh-mute"}`}>{r.score}</span>
        </li>
      ))}
    </ul>
  );
}

/** A CV page with the member's edit bar laid across it. */
export function CvVisual() {
  return (
    <div className="relative">
      <div className="mx-auto w-[82%] rounded-t-lg border border-b-0 border-jh-line bg-white px-7 pb-10 pt-7 shadow-lp">
        <p className="text-center font-display text-lg font-bold text-jh-ink">Sam Rivera</p>
        <p className="mt-1 text-center text-xs text-jh-mute">Senior Product Manager · Payments</p>
        <div className="mt-5 space-y-5 border-t border-jh-line pt-5">
          <Bars widths={["100%", "94%", "72%"]} />
          <div className="h-10" />
          <Bars widths={["96%", "100%", "88%", "54%"]} />
          <Bars widths={["100%", "90%"]} />
        </div>
      </div>
      <div className="absolute inset-x-0 top-[138px] flex items-center justify-between gap-3 rounded-pill border-2 border-jh-red bg-white py-2.5 pl-5 pr-2.5 shadow-lp">
        <span className="truncate text-sm text-jh-ink">Lead with the payments launch<span className="lp-caret" /></span>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-jh-ink text-white"><Check size={16} /></span>
      </div>
    </div>
  );
}

const DUE = [
  { who: "Reply from the recruiter", where: "Northwind Labs", tag: "Interview invite", tone: GREEN },
  { who: "Follow up with the hiring manager", where: "Halden Bank", tag: "Due today", tone: "bg-[#fdf0dc] text-jh-warn" },
  { who: "Nudge the talent partner", where: "Orbit Health", tag: "In 3 days", tone: "bg-jh-mist text-jh-body" },
];

export function FollowupsVisual() {
  return (
    <div className={`p-5 sm:p-6 ${PANEL}`}>
      <ul className="divide-y divide-jh-line">
        {DUE.map((f) => (
          <li key={f.who} className="flex items-center justify-between gap-3 py-3.5 first:pt-0">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-jh-ink">{f.who}</p>
              <p className="truncate text-xs text-jh-mute">{f.where}</p>
            </div>
            <span className={`${TAG} ${f.tone}`}>{f.tag}</span>
          </li>
        ))}
      </ul>
      <div className="rounded-md bg-jh-mist p-4">
        <p className="text-sm leading-relaxed text-jh-body">Hi Priya, I had one more thought on the checkout work we discussed&hellip;</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-jh-mute">Draft, waiting for you</span>
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-jh-ink px-3.5 py-2 font-display text-xs font-semibold text-white"><Send size={12} /> Send</span>
        </div>
      </div>
    </div>
  );
}

const SCORES = [["Skills", 94], ["Seniority", 88], ["Location", 100], ["Salary", 76]] as const;

export function ScoreVisual() {
  return (
    <div className={`p-5 ${PANEL}`}>
      <ul className="space-y-3.5">
        {SCORES.map(([label, pct]) => (
          <li key={label} className="grid grid-cols-[5rem_1fr] items-center gap-3 text-xs font-medium text-jh-ink">
            {label}
            <span className="h-2 overflow-hidden rounded-pill bg-jh-line"><span className="block h-full rounded-pill bg-jh-ink" style={{ width: `${pct}%` }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function InterviewVisual() {
  return (
    <div className="space-y-3">
      <p className={`mr-8 px-4 py-3 text-sm text-jh-ink ${PANEL}`}>Tell me about a launch that went wrong.</p>
      <div className={`ml-8 px-4 py-3 ${PANEL}`}>
        <p className="font-display text-sm font-semibold text-jh-ink">The delayed payments launch</p>
        <p className="mt-0.5 text-xs text-jh-mute">From your story bank</p>
      </div>
    </div>
  );
}

const BOARD = [{ name: "Applied", cards: 3 }, { name: "Interview", cards: 2 }, { name: "Offer", cards: 1 }];

export function BoardVisual() {
  return (
    <div className="grid grid-cols-3 items-start gap-2.5">
      {BOARD.map((c) => (
        <div key={c.name} className={`p-2.5 ${PANEL}`}>
          <p className="font-display text-xs font-semibold text-jh-ink">{c.name}</p>
          <div className="mt-2.5 space-y-2">
            {Array.from({ length: c.cards }, (_, i) => (
              <div key={i} className="space-y-1.5 rounded-xs border border-jh-line bg-white p-2"><div className="h-1.5 w-4/5 rounded-pill bg-jh-ink/70" /><div className="h-1.5 w-1/2 rounded-pill bg-jh-line-2" /></div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
