import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarClock, Check, ChevronDown, CircleDashed, FileText, Gauge, Kanban, Mail, Mic, Radar, Send, ShieldCheck } from "lucide-react";
import SignedInRedirect from "@/components/legal/SignedInRedirect";
import { STORIES, STORIES_URL, type Story } from "@/components/landing/stories";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${LEGAL.product} — the job-search workspace for JobHackers Global members`,
  description: `${LEGAL.product} finds roles that fit, tracks every application and follow-up, and helps you write CVs, cover letters and follow-ups — you decide and you press send.`,
};

// The public home page. Visitors, and the Google and Microsoft app reviewers, see what JobHackers is, how it uses a
// connected mailbox (#email), and the links to the Privacy Policy and Terms — the OAuth consent screen points here.
// Signed-in members are sent on to Today. Server-rendered, no client code of its own: the ticker is CSS and the FAQ is
// <details>, so it reads without JavaScript.
//
// The product panels below are illustrations (made-up companies and roles), hidden from assistive tech. The member
// stories are real and come from components/landing/stories.ts.

const CTA = "inline-flex items-center justify-center gap-2 rounded-pill bg-jh-red font-display font-semibold text-white shadow-jh-2 transition-colors duration-200 ease-out hover:bg-jh-red-deep";
const CTA_DARK = "inline-flex items-center justify-center gap-2 rounded-pill bg-jh-ink px-5 py-3 font-display text-ui font-semibold text-white transition-colors duration-200 ease-out hover:bg-black";
const CHIP = "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 font-display text-xs font-semibold";

const FEATURES = [
  { icon: Radar, title: "Explore", body: "Scan the careers pages and job boards you track, filtered by your target roles, location and dealbreakers." },
  { icon: Gauge, title: "Evaluate", body: "Every role is scored against your profile, so you know which few deserve a real application before you spend an evening on one." },
  { icon: FileText, title: "Tailored CV and cover letter", body: "Drafted for each role from your own documents. You edit them, and nothing leaves until you say so." },
  { icon: Mic, title: "Interview prep", body: "A story bank of your best examples and prep notes for the role in front of you." },
  { icon: CalendarClock, title: "Follow-ups", body: "A schedule for each application tells you who to nudge and when. Draft the message, review it, send it." },
  { icon: Kanban, title: "Pipeline", body: "One board from first look to offer, so every application, contact and reply has a place." },
];

const FAQS = [
  { q: `Does ${LEGAL.product} apply to jobs for me?`, a: `No. ${LEGAL.product} finds and scores roles, drafts your CV, cover letter and messages, and keeps track of what is due. You decide every application and you press send on every message. That is the point: apply better to fewer.` },
  { q: "Who is it for?", a: `${LEGAL.product} is the job-search workspace for JobHackers Global members. It puts the method you work through in the programme into one place: targets, applications, follow-ups and interview prep.` },
  { q: "Do I have to connect my email?", a: `No, it is optional. If you connect Gmail, Outlook or another mailbox, ${LEGAL.product} sends the follow-ups you write and review from your own address and shows replies next to the right application. You can disconnect at any time.` },
  { q: "What happens to my data?", a: "Your email is never sold, never used for advertising and never used to train AI models. Only the messages that belong to your job search are kept; the rest of your mailbox is not stored. The Privacy Policy has the details." },
  { q: "Where do the member stories come from?", a: "They are published by JobHackers Global and describe members' results in the JobHackers Global programme. Every job search is different and results vary." },
];

const TICKER = STORIES.filter((s) => s.result);

function Avatar({ story, size }: { story: Story; size: number }) {
  return <Image src={story.img} alt="" width={size} height={size} className="shrink-0 rounded-full bg-jh-mist object-cover" style={{ width: size, height: size }} />;
}

function TickerCard({ story }: { story: Story }) {
  return (
    <li className="pr-4">
      <div className="flex w-72 items-center gap-3 rounded-lg border border-jh-line bg-white p-4 shadow-jh-1">
        <Avatar story={story} size={44} />
        <div className="min-w-0">
          <p className="truncate text-xs text-jh-mute">{story.name}{story.flag ? ` ${story.flag}` : ""}</p>
          <p className="font-display text-sm font-semibold leading-snug text-jh-ink">{story.result}</p>
        </div>
      </div>
    </li>
  );
}

function StoryCard({ story }: { story: Story }) {
  return (
    <li className="mb-5 break-inside-avoid">
      <figure className="rounded-lg border border-jh-line bg-white p-6 shadow-jh-1">
        <figcaption className="flex items-center gap-3">
          <Avatar story={story} size={48} />
          <div className="min-w-0">
            <p className="font-display text-ui font-semibold text-jh-ink">{story.name}{story.flag ? ` ${story.flag}` : ""}</p>
            {story.role && <p className="text-label text-jh-mute">{story.role}</p>}
          </div>
        </figcaption>
        <blockquote className="mt-4">
          <p className="font-display text-base font-semibold leading-snug text-jh-ink">{story.headline}</p>
          {story.body && <p className="mt-2 text-sm leading-relaxed text-jh-body">{story.body}</p>}
        </blockquote>
      </figure>
    </li>
  );
}

/** One of the three large panels: the pitch on one side, a picture of the product on the other. */
function Panel({ step, title, body, points, flip, children }: { step: string; title: string; body: string; points: string[]; flip?: boolean; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-1 items-center gap-8 rounded-[28px] bg-jh-mist p-6 sm:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14">
      <div className={flip ? "min-w-0 lg:order-2" : "min-w-0"}>
        <span className={`${CHIP} bg-white text-jh-ink shadow-jh-1`}>{step}</span>
        <h3 className="mt-5 text-3xl font-bold sm:text-4xl">{title}</h3>
        <p className="mt-4 max-w-md text-lg text-jh-body">{body}</p>
        <ul className="mt-6 space-y-2.5">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-2.5 text-ui text-jh-body"><Check size={18} className="mt-0.5 shrink-0 text-rb-green-dark" aria-hidden />{p}</li>
          ))}
        </ul>
        <Link href="/login" className={`${CTA_DARK} mt-8`}>Start now <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <div aria-hidden className="min-w-0 rounded-xl border border-jh-line bg-white p-5 shadow-jh-3 sm:p-6">{children}</div>
    </li>
  );
}

function MockHead({ title, chip }: { title: string; chip: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <span className="font-display text-sm font-semibold text-jh-ink">{title}</span>
      <span className={`${CHIP} bg-rb-green-soft text-rb-green-dark`}><Check size={12} />{chip}</span>
    </div>
  );
}

const MOCK_ROLES = [
  { role: "Senior Product Manager", where: "Northwind Labs · Remote", score: "4.6" },
  { role: "Product Lead, Payments", where: "Halden Bank · London", score: "4.3" },
  { role: "Group Product Manager", where: "Orbit Health · Berlin", score: "4.1" },
  { role: "Product Owner", where: "Castell Retail · Hybrid", score: "3.4" },
];

const MOCK_KIT = [
  { label: "Evaluation", note: "Strong fit · 4.6", done: true },
  { label: "Tailored CV", note: "Ready to review", done: true },
  { label: "Cover letter", note: "Ready to review", done: true },
  { label: "Interview prep", note: "3 stories matched", done: false },
];

const MOCK_FOLLOWUPS = [
  { who: "Reply from the recruiter", where: "Northwind Labs", tag: "Interview invite", tone: "bg-rb-green-soft text-rb-green-dark" },
  { who: "Follow up with the hiring manager", where: "Halden Bank", tag: "Due today", tone: "bg-[#fdf3e2] text-jh-warn" },
  { who: "Nudge the talent partner", where: "Orbit Health", tag: "In 3 days", tone: "bg-jh-mist text-jh-body" },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-jh-body">
      <SignedInRedirect />

      <header className="sticky top-0 z-20 border-b border-jh-line/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5" aria-label={`${LEGAL.product} home`}>
            <Image src="/logo-hand.png" alt="" width={32} height={32} aria-hidden loading="eager" />
            <span className="font-display text-lg font-semibold text-jh-ink">{LEGAL.product}</span>
          </Link>
          <nav aria-label="Page" className="hidden items-center gap-7 font-display text-sm font-medium text-jh-body md:flex">
            <a href="#how" className="transition-colors hover:text-jh-ink">How it works</a>
            <a href="#stories" className="transition-colors hover:text-jh-ink">Stories</a>
            <a href="#email" className="transition-colors hover:text-jh-ink">Your email</a>
            <a href="#faq" className="transition-colors hover:text-jh-ink">FAQ</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hidden font-display text-sm font-medium text-jh-body transition-colors hover:text-jh-ink sm:inline">Privacy Policy</Link>
            <Link href="/login" className={`${CTA} px-5 py-2.5 text-sm shadow-none`}>Sign in</Link>
          </div>
        </div>
      </header>

      <main>
        {/* ---- Hero ---- */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,#fdf1f2_0%,rgba(255,255,255,0)_100%)]" />
          <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-16 text-center sm:pt-24">
            <p className={`${CHIP} border border-jh-line bg-white py-1.5 text-jh-ink shadow-jh-1`}><span aria-hidden>🏆</span> 3,000+ people coached by JobHackers Global</p>
            <h1 className="mt-7 text-[2.6rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl xl:text-7xl">
              Stop applying everywhere.
              <span className="block text-jh-red">Start landing interviews.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-jh-body sm:text-xl">{LEGAL.product} is the job-search workspace for JobHackers Global members. It finds roles that fit you, tailors your CV and cover letter, and tells you who to follow up with and when. You decide every application and you press send.</p>
            <div className="mt-9 flex flex-col items-center gap-3">
              <Link href="/login" className={`${CTA} px-9 py-4 text-lg`}>Start now <ArrowRight size={20} aria-hidden /></Link>
              <p className="text-sm text-jh-mute">Sign in or create your account. Apply better to fewer.</p>
            </div>
          </div>

          <div className="relative pb-16 sm:pb-20">
            <h2 className="mb-6 px-5 text-center font-display text-sm font-semibold uppercase tracking-[0.08em] text-jh-mute">Results from JobHackers Global members</h2>
            <div className="lp-fade-x overflow-hidden motion-reduce:overflow-x-auto">
              <div className="lp-marquee">
                <ul className="flex">{TICKER.map((s) => <TickerCard key={s.id} story={s} />)}</ul>
                <ul className="flex" aria-hidden>{TICKER.map((s) => <TickerCard key={s.id} story={s} />)}</ul>
              </div>
            </div>
          </div>
        </section>

        {/* ---- The three panels ---- */}
        <section id="how" aria-labelledby="h-how" className="scroll-mt-20 px-5 py-12 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <h2 id="h-how" className="mx-auto max-w-3xl text-center text-3xl font-bold sm:text-5xl sm:leading-[1.1]">Fewer applications. <span className="text-jh-red">Better ones.</span></h2>
            <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-jh-mute">One workspace for the whole search, from the first scan to the reply in your inbox.</p>
            <ol className="mt-12 space-y-6">
              <Panel step="Find" title="Roles that fit, scored for you" body={`${LEGAL.product} scans the careers pages and job boards you track and scores each role against your profile.`} points={["Filtered by your target roles, location and dealbreakers", "A fit score on every role, so you know where to spend your time", "Advertised roles and the hidden market in one pipeline"]}>
                <MockHead title="Explore" chip="4 new roles" />
                <ul className="divide-y divide-jh-line border-t border-jh-line">
                  {MOCK_ROLES.map((r) => (
                    <li key={r.role} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-jh-ink">{r.role}</p>
                        <p className="truncate text-xs text-jh-mute">{r.where}</p>
                      </div>
                      <span className={`font-mono text-sm font-semibold tabular-nums ${Number(r.score) >= 4 ? "text-jh-ink" : "text-jh-mute"}`}>{r.score}</span>
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel flip step="Apply" title="A tailored application, built from your own documents" body="For the roles worth it, get an evaluation, a tailored CV, a cover letter and interview prep in one kit." points={["Drafted from your CV and your story bank, not from a template", "You review and edit everything before it goes anywhere", "Nothing is submitted on your behalf"]}>
                <MockHead title="Senior Product Manager · Northwind Labs" chip="Kit ready" />
                <ul className="divide-y divide-jh-line border-t border-jh-line">
                  {MOCK_KIT.map((k) => (
                    <li key={k.label} className="flex items-center gap-3 py-3">
                      {k.done ? <Check size={18} className="shrink-0 text-rb-green-dark" /> : <CircleDashed size={18} className="shrink-0 text-jh-mute" />}
                      <span className="font-display text-sm font-semibold text-jh-ink">{k.label}</span>
                      <span className="ml-auto text-xs text-jh-mute">{k.note}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-sm bg-jh-mist px-4 py-3 text-xs text-jh-body">You review it. You send it.</p>
              </Panel>

              <Panel step="Follow up" title="Never miss a follow-up or a reply" body="A schedule for each application tells you who to nudge and when. Connect your mailbox and replies show up next to the application." points={["Draft the message, review it, send it from your own address", "Replies from recruiters and hiring managers land beside the right application", "Connecting a mailbox is optional"]}>
                <MockHead title="Follow-ups" chip="1 reply" />
                <ul className="divide-y divide-jh-line border-t border-jh-line">
                  {MOCK_FOLLOWUPS.map((f) => (
                    <li key={f.who} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-jh-ink">{f.who}</p>
                        <p className="truncate text-xs text-jh-mute">{f.where}</p>
                      </div>
                      <span className={`${CHIP} shrink-0 px-2.5 py-0.5 ${f.tone}`}>{f.tag}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-center justify-between gap-3 rounded-sm bg-jh-mist px-4 py-3">
                  <span className="flex items-center gap-2 text-xs text-jh-body"><Mail size={14} /> Draft ready for you to review</span>
                  <span className="inline-flex items-center gap-1.5 rounded-pill bg-jh-ink px-3 py-1.5 font-display text-xs font-semibold text-white"><Send size={12} /> Send</span>
                </div>
              </Panel>
            </ol>
          </div>
        </section>

        {/* ---- Feature grid ---- */}
        <section aria-labelledby="h-features" className="px-5 py-12 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <h2 id="h-features" className="mx-auto max-w-3xl text-center text-3xl font-bold sm:text-5xl sm:leading-[1.1]">Everything your job search needs, in one place</h2>
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <li key={title} className="rounded-lg border border-jh-line bg-white p-7 shadow-jh-1">
                  <span className="grid h-11 w-11 place-items-center rounded-md bg-jh-red-tint text-jh-red"><Icon size={22} aria-hidden /></span>
                  <h3 className="mt-5 text-lg">{title}</h3>
                  <p className="mt-2 text-ui leading-relaxed text-jh-body">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---- Member stories ---- */}
        <section id="stories" aria-labelledby="h-stories" className="scroll-mt-20 bg-jh-mist px-5 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <h2 id="h-stories" className="mx-auto max-w-3xl text-center text-3xl font-bold sm:text-5xl sm:leading-[1.1]">3,000+ job seekers have been through JobHackers Global</h2>
            <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-jh-mute">Stories from members of the JobHackers Global programme, in their own words.</p>
            <ul className="mt-12 gap-5 sm:columns-2 lg:columns-3">
              {STORIES.map((s) => <StoryCard key={s.id} story={s} />)}
            </ul>
            <div className="mt-6 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <Link href="/login" className={`${CTA} px-7 py-3.5 text-base`}>Start now <ArrowRight size={18} aria-hidden /></Link>
              <a href={STORIES_URL} target="_blank" rel="noopener noreferrer" className="link text-sm">Read every story on jobhackers.global</a>
            </div>
          </div>
        </section>

        {/* ---- Email: what the OAuth reviewers read. Keep the wording in step with /privacy#email. ---- */}
        <section id="email" aria-labelledby="h-email" className="scroll-mt-20 px-5 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div>
              <span className="grid h-11 w-11 place-items-center rounded-md bg-rb-green-soft text-rb-green-dark"><ShieldCheck size={22} aria-hidden /></span>
              <h2 id="h-email" className="mt-5 text-3xl font-bold sm:text-4xl">Connecting Gmail or Outlook</h2>
              <p className="mt-4 text-lg text-jh-mute">Optional, limited to your job search, and yours to switch off at any time.</p>
            </div>
            <div className="space-y-4 text-base leading-relaxed">
              <p>Connecting a mailbox is optional. If you link Gmail, Outlook or another mailbox, {LEGAL.product} uses it for two things only:</p>
              <ul className="list-disc space-y-3 pl-5">
                <li><strong>Sending your follow-ups.</strong> When you press Send on a message you wrote and reviewed, it goes from your own address to the recipient you chose. {LEGAL.product} never sends email on its own or in bulk.</li>
                <li><strong>Spotting replies.</strong> It looks for replies in the threads you started, mail to or from the contacts you saved, and hiring mail — like an interview invite — from companies you applied to, so each reply appears next to its application. Only those messages are kept; the rest of your mailbox isn&rsquo;t stored.</li>
              </ul>
              <p>Your email is never sold, never used for advertising and never used to train AI models. You can disconnect at any time, and access is removed immediately. Details are in our <Link href="/privacy#email" className="link">Privacy Policy</Link>.</p>
              <p className="text-sm text-jh-mute">{LEGAL.product}&rsquo;s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" className="link text-sm" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
            </div>
          </div>
        </section>

        {/* ---- FAQ ---- */}
        <section id="faq" aria-labelledby="h-faq" className="scroll-mt-20 px-5 pb-16 sm:pb-20">
          <div className="mx-auto max-w-3xl">
            <h2 id="h-faq" className="text-center text-3xl font-bold sm:text-5xl">Frequently asked questions</h2>
            <div className="lp-faq mt-10 space-y-3">
              {FAQS.map((f) => (
                <details key={f.q} className="group rounded-lg border border-jh-line bg-white px-6 shadow-jh-1">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 py-5 font-display text-base font-semibold text-jh-ink">
                    {f.q}
                    <ChevronDown size={20} aria-hidden className="shrink-0 text-jh-mute transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 text-ui leading-relaxed text-jh-body">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---- Closing call to action ---- */}
        <section aria-labelledby="h-cta" className="px-5 pb-16 sm:pb-20">
          <div className="mx-auto max-w-6xl rounded-[28px] bg-jh-ink px-6 py-14 text-center sm:py-20">
            <h2 id="h-cta" className="mx-auto max-w-2xl text-3xl font-bold text-white sm:text-5xl sm:leading-[1.1]">Apply better to fewer.</h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">Find the roles worth your time, send applications you are proud of, and follow up on every one.</p>
            <Link href="/login" className={`${CTA} mt-9 px-9 py-4 text-lg`}>Start now <ArrowRight size={20} aria-hidden /></Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-jh-line px-5 py-8 text-sm text-jh-mute">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2">
          <span>© {new Date().getFullYear()} {LEGAL.entity}</span>
          <Link href="/privacy" className="link text-sm">Privacy Policy</Link>
          <Link href="/terms" className="link text-sm">Terms of Service</Link>
          <Link href="/extension/privacy" className="link text-sm">Browser extension privacy</Link>
          <a href={`mailto:${LEGAL.contactEmail}`} className="link text-sm">{LEGAL.contactEmail}</a>
        </div>
      </footer>
    </div>
  );
}
