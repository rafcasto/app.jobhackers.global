import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, ShieldCheck } from "lucide-react";
import SignedInRedirect from "@/components/legal/SignedInRedirect";
import { STORIES, type Story } from "@/components/landing/stories";
import { BoardVisual, CvVisual, FollowupsVisual, HeroCards, InterviewVisual, RolesVisual, ScoreVisual } from "@/components/landing/visuals";
import { outboundHref, type OutboundFrom } from "@/lib/access/outbound";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${LEGAL.product} — the job-search workspace for JobHackers Global members`,
  description: `${LEGAL.product} finds roles that fit, tracks every application and follow-up, and helps you write CVs, cover letters and follow-ups — you decide and you press send.`,
};

// The public home page. Gmail is the only mailbox offered today, so it is the only one named here. Visitors, and the
// Google app reviewers, see what JobHackers is, how it uses a
// connected mailbox (#email), and the links to the Privacy Policy and Terms — the OAuth consent screen points here.
// Signed-in members are sent on to Today. Server-rendered, no client code of its own: the motion is CSS, and the FAQ and
// the long stories are <details>, so it reads without JavaScript.
//
// The product pictures (components/landing/visuals.tsx) are illustrations, hidden from assistive tech. The member
// stories are real and come from components/landing/stories.ts.

const CTA = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-pill bg-jh-red font-display font-semibold text-white shadow-lp-cta transition-colors duration-200 ease-out hover:bg-jh-red-deep";
const CTA_LIGHT = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-jh-line bg-white px-5 py-2.5 font-display text-sm font-semibold text-jh-ink shadow-jh-2 transition-colors duration-200 ease-out hover:border-jh-ink";
const H2 = "text-balance text-center text-3xl font-normal tracking-tight sm:text-5xl sm:leading-[1.12]";
const WRAP = "mx-auto max-w-6xl";

const TILES = [
  { title: "Know which roles deserve you", body: "Every role is scored against your profile before you spend an evening on it.", wash: "lp-heat", Visual: ScoreVisual },
  { title: "Walk in with your stories ready", body: "A story bank of your best examples, with prep notes for the role in front of you.", wash: "lp-cool", Visual: InterviewVisual },
  { title: "See the whole search at once", body: "One board from first look to offer. Every application, contact and reply has a place.", wash: "lp-dusk", Visual: BoardVisual },
];

const FAQS = [
  { q: `Does ${LEGAL.product} apply to jobs for me?`, a: `No. ${LEGAL.product} finds and scores roles, drafts your CV, cover letter and messages, and keeps track of what is due. You decide every application and you press send on every message. That is the point: apply better to fewer.` },
  { q: "Who is it for?", a: `${LEGAL.product} is the job-search workspace for JobHackers Global members. It puts the method you work through in the programme into one place: targets, applications, follow-ups and interview prep. Only members can use it: accounts are created from a personal invitation.` },
  { q: "Do I have to connect my email?", a: `No, it is optional. If you connect Gmail, ${LEGAL.product} sends the follow-ups you write and review from your own address and shows replies next to the right application. You can disconnect at any time.` },
  { q: "What happens to my data?", a: "Your email is never sold, never used for advertising and never used to train AI models. Only the messages that belong to your job search are kept; the rest of your mailbox is not stored. The Privacy Policy has the details." },
  { q: "Where do the member stories come from?", a: "They are published by JobHackers Global and describe members' results in the JobHackers Global programme. Every job search is different and results vary." },
];

const TICKER = STORIES.filter((s) => s.result);
const FACES = STORIES.filter((s) => s.flag).slice(0, 4);
/** Stories longer than this start folded. */
const FOLD_AT = 240;

function Avatar({ story, size, className = "" }: { story: Story; size: number; className?: string }) {
  return <Image src={story.img} alt="" width={size} height={size} className={`shrink-0 rounded-full bg-jh-mist object-cover ${className}`} style={{ width: size, height: size }} />;
}

function TickerCard({ story }: { story: Story }) {
  return (
    <li className="pr-3">
      <div className="flex items-center gap-3 rounded-pill bg-white py-2 pl-2 pr-6 shadow-jh-1">
        <Avatar story={story} size={44} />
        <div className="whitespace-nowrap">
          <p className="font-display text-sm font-semibold text-jh-ink">{story.result}</p>
          <p className="text-xs text-jh-mute">{story.name}{story.flag ? ` ${story.flag}` : ""}</p>
        </div>
      </div>
    </li>
  );
}

function StoryCard({ story }: { story: Story }) {
  const long = (story.body?.length ?? 0) > FOLD_AT;
  return (
    <li className="mb-4 break-inside-avoid">
      <figure className="rounded-xl bg-white p-6 shadow-jh-1">
        <figcaption className="flex items-center gap-3">
          <Avatar story={story} size={44} />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-jh-ink">{story.name}{story.flag ? ` ${story.flag}` : ""}</p>
            {story.role && <p className="text-label text-jh-mute">{story.role}</p>}
          </div>
        </figcaption>
        <blockquote className="mt-4">
          <p className="font-display text-lg font-semibold leading-snug text-jh-ink">{story.headline}</p>
          {story.body && !long && <p className="mt-2 text-sm leading-relaxed text-jh-body">{story.body}</p>}
          {story.body && long && (
            <details className="lp-fold group mt-2">
              <summary className="cursor-pointer">
                <span className="line-clamp-4 text-sm leading-relaxed text-jh-body group-open:line-clamp-none">{story.body}</span>
                <span className="mt-2 inline-block font-display text-sm font-semibold text-jh-ink underline decoration-jh-line-2 underline-offset-4 group-open:hidden">Read the full story</span>
                <span className="mt-2 hidden font-display text-sm font-semibold text-jh-ink underline decoration-jh-line-2 underline-offset-4 group-open:inline-block">Show less</span>
              </summary>
            </details>
          )}
        </blockquote>
      </figure>
    </li>
  );
}

/** Every button but Sign in: out to jobhackers.global, counted on the way (app/go/jobhackers). A plain link, so nothing prefetches it. */
function JoinLink({ from, className, arrow }: { from: OutboundFrom; className: string; arrow: number }) {
  return <a href={outboundHref(from)} rel="nofollow" className={className}>Become a member <ArrowRight size={arrow} aria-hidden /></a>;
}

function Pitch({ from, step, title, body, points }: { from: OutboundFrom; step: string; title: string; body: string; points: string[] }) {
  return (
    <>
      <p className="font-display text-sm font-semibold text-jh-red">{step}</p>
      <h3 className="mt-2 text-balance text-2xl font-semibold sm:text-[28px] sm:leading-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-relaxed text-jh-body">{body}</p>
      <ul className="mt-5 space-y-2">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-2.5 text-ui text-jh-body"><Check size={18} className="mt-0.5 shrink-0 text-rb-green-dark" aria-hidden />{p}</li>
        ))}
      </ul>
      <JoinLink from={from} className={`${CTA_LIGHT} mt-7`} arrow={16} />
    </>
  );
}

export default function Home() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-jh-mist text-jh-body">
      <SignedInRedirect />
      <div aria-hidden className="lp-dome pointer-events-none absolute inset-x-0 top-0 h-[860px]" />

      <header className="sticky top-3 z-30 px-3 pt-3 sm:px-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 rounded-pill border border-white/70 bg-white/75 py-2 pl-5 pr-2 shadow-jh-2 backdrop-blur-xl">
          <Link href="/" className="flex items-center gap-2.5" aria-label={`${LEGAL.product} home`}>
            <Image src="/logo-hand.png" alt="" width={30} height={30} aria-hidden loading="eager" />
            <span className="font-display text-lg font-semibold text-jh-ink">{LEGAL.product}</span>
          </Link>
          <nav aria-label="Page" className="hidden items-center gap-7 font-display text-sm font-medium text-jh-body lg:flex">
            <a href="#how" className="transition-colors hover:text-jh-ink">How it works</a>
            <a href="#stories" className="transition-colors hover:text-jh-ink">Stories</a>
            <a href="#email" className="transition-colors hover:text-jh-ink">Your email</a>
            <a href="#faq" className="transition-colors hover:text-jh-ink">FAQ</a>
          </nav>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hidden font-display text-sm font-medium text-jh-body transition-colors hover:text-jh-ink sm:inline">Privacy Policy</Link>
            <Link href="/login" className={`${CTA} px-5 py-2.5 text-sm`}>Sign in</Link>
          </div>
        </div>
      </header>

      <main className="relative">
        {/* ---- Hero ---- */}
        <section>
          <div className={`${WRAP} px-5 pt-12 text-center sm:pt-16`}>
            <p className="inline-flex items-center gap-2 whitespace-nowrap rounded-pill bg-white/80 sm:gap-3 py-1.5 pl-2 pr-4 font-display text-xs font-medium text-jh-ink shadow-jh-1 sm:text-label">
              <span aria-hidden className="flex -space-x-2">{FACES.map((s) => <Avatar key={s.id} story={s} size={26} className="ring-2 ring-white" />)}</span>
              <span>3,000+ people coached<span className="hidden sm:inline"> by JobHackers Global</span></span>
            </p>
            <h1 className="mt-6 text-[2.3rem] font-normal leading-[1.15] tracking-tight sm:text-5xl sm:leading-[1.15] lg:text-[4.25rem] lg:leading-[1.15]">
              Stop applying everywhere.
              <span className="block font-bold text-jh-red">Start landing interviews.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-balance text-lg leading-relaxed text-jh-body">The job-search workspace for JobHackers Global members. It finds roles that fit you, tailors your CV and cover letter, and tells you who to follow up with. You decide every application and you press send.</p>
            <p className="mt-6 font-display text-base font-semibold text-jh-ink">This app is for JobHackers Global members only.</p>
            <JoinLink from="hero" className={`${CTA} mt-4 px-9 py-4 text-lg`} arrow={20} />
            <p className="mt-3 text-sm text-jh-body">Already a member? <Link href="/login" className="link text-sm">Sign in</Link></p>
            <div aria-hidden className="mt-12"><HeroCards /></div>
          </div>

          <div className="pb-14 pt-16 sm:pb-20">
            <h2 className="mb-5 px-5 text-center font-display text-base font-medium text-jh-mute">Results from JobHackers Global members</h2>
            <div className="lp-fade-x overflow-hidden motion-reduce:overflow-x-auto">
              <div className="lp-marquee py-1">
                <ul className="flex">{TICKER.map((s) => <TickerCard key={s.id} story={s} />)}</ul>
                <ul className="flex" aria-hidden>{TICKER.map((s) => <TickerCard key={s.id} story={s} />)}</ul>
              </div>
            </div>
          </div>
        </section>

        {/* ---- How it works: two cards over one wide ---- */}
        <section id="how" aria-labelledby="h-how" className="scroll-mt-24 px-5 py-12 sm:py-16">
          <div className={WRAP}>
            <h2 id="h-how" className={H2}>Fewer applications. <span className="block font-bold">Better ones.</span></h2>
            <ol className="mt-12 grid gap-5 lg:grid-cols-2">
              <li className="lp-reveal flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-white shadow-jh-1">
                <div className="p-7 sm:p-10">
                  <Pitch from="find" step="Find" title="Roles that fit, scored for you" body={`${LEGAL.product} scans the careers pages and job boards you track and scores each role against your profile.`} points={["Filtered by your target roles, location and dealbreakers", "Advertised roles and the hidden market in one pipeline"]} />
                </div>
                <div aria-hidden className="lp-cool mt-auto h-[330px] overflow-hidden px-6 pt-8 sm:px-12"><RolesVisual /></div>
              </li>
              <li className="lp-reveal flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-white shadow-jh-1">
                <div className="p-7 sm:p-10">
                  <Pitch from="apply" step="Apply" title="A CV and cover letter for each role" body="For the roles worth it, get an evaluation, a tailored CV, a cover letter and interview prep in one kit." points={["Drafted from your own documents, not from a template", "You edit everything, and nothing is submitted for you"]} />
                </div>
                <div aria-hidden className="lp-blush mt-auto h-[330px] overflow-hidden px-6 pt-8 sm:px-12"><CvVisual /></div>
              </li>
              <li className="lp-reveal grid min-w-0 overflow-hidden rounded-[28px] bg-white shadow-jh-1 lg:col-span-2 lg:grid-cols-[1fr_1.25fr]">
                <div className="p-7 sm:p-10 lg:py-14">
                  <Pitch from="follow-up" step="Follow up" title="Never miss a reply or a follow-up" body="A schedule for each application tells you who to nudge and when. Connect Gmail and replies show up next to the application." points={["Review each message, then send it from your own address", "Connecting Gmail is optional"]} />
                </div>
                <div aria-hidden className="lp-heat grid min-w-0 items-center px-5 py-10 sm:px-12"><div className="mx-auto w-full min-w-0 max-w-md"><FollowupsVisual /></div></div>
              </li>
            </ol>
          </div>
        </section>

        {/* ---- Three more tools ---- */}
        <section aria-labelledby="h-features" className="px-5 py-14 sm:py-20">
          <div className={WRAP}>
            <h2 id="h-features" className={H2}>Everything your search needs, <span className="block font-bold">in one place</span></h2>
            <ul className="mt-12 grid gap-x-6 gap-y-12 md:grid-cols-3">
              {TILES.map(({ title, body, wash, Visual }) => (
                <li key={title} className="lp-reveal flex min-w-0 flex-col">
                  <div aria-hidden className={`${wash} grid h-64 items-center overflow-hidden rounded-xl px-6`}><div className="min-w-0"><Visual /></div></div>
                  <h3 className="mt-6 text-lg">{title}</h3>
                  <p className="mt-2 text-ui leading-relaxed text-jh-body">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---- Member stories ---- */}
        <section id="stories" aria-labelledby="h-stories" className="scroll-mt-24 px-5 py-14 sm:py-20">
          <div className={WRAP}>
            <h2 id="h-stories" className={H2}><span className="block font-bold">3,000+ job seekers</span> have been through JobHackers Global</h2>
            <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-jh-body">Stories from members of the programme, in their own words.</p>
            <ul className="mt-12 gap-4 sm:columns-2 lg:columns-3">
              {STORIES.map((s) => <StoryCard key={s.id} story={s} />)}
            </ul>
            <div className="mt-8 flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
              <JoinLink from="stories" className={`${CTA} px-7 py-3.5 text-base`} arrow={18} />
              <a href={outboundHref("stories-link")} target="_blank" rel="noopener noreferrer nofollow" className="link text-sm">Read every story on jobhackers.global</a>
            </div>
          </div>
        </section>

        {/* ---- Email: what the OAuth reviewers read. Keep the wording in step with /privacy#email. ---- */}
        <section id="email" aria-labelledby="h-email" className="scroll-mt-24 px-5 py-12 sm:py-16">
          <div className={`${WRAP} grid gap-10 rounded-[28px] bg-white p-7 shadow-jh-1 sm:p-12 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:p-16`}>
            <div>
              <ShieldCheck size={36} strokeWidth={1.5} aria-hidden className="text-rb-green-dark" />
              <h2 id="h-email" className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">Connecting Gmail</h2>
              <p className="mt-4 text-lg text-jh-mute">Optional, limited to your job search, and yours to switch off at any time.</p>
            </div>
            <div className="space-y-4 text-base leading-relaxed">
              <p>Connecting Gmail is optional. If you link it, {LEGAL.product} uses it for two things only:</p>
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
        <section id="faq" aria-labelledby="h-faq" className="scroll-mt-24 px-5 py-14 sm:py-20">
          <div className="mx-auto max-w-3xl">
            <h2 id="h-faq" className={H2}>Frequently asked <span className="font-bold">questions</span></h2>
            <div className="lp-fold mt-10 space-y-3">
              {FAQS.map((f) => (
                <details key={f.q} className="group rounded-lg bg-white px-6 shadow-jh-1">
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
        <section aria-labelledby="h-cta" className="px-5 pb-10">
          <div className={`${WRAP} lp-night relative overflow-hidden rounded-[28px] px-6 py-16 text-center sm:py-24`}>
            <Image src="/logo-hand.png" alt="" width={420} height={410} aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 w-72 -rotate-12 opacity-[0.07] brightness-0 invert sm:w-[420px]" />
            <h2 id="h-cta" className="relative mx-auto max-w-2xl text-4xl font-bold tracking-tight text-white sm:text-6xl">Apply better to fewer.</h2>
            <p className="relative mx-auto mt-5 max-w-xl text-lg text-white/80">Find the roles worth your time, send applications you are proud of, and follow up on every one.</p>
            <JoinLink from="closing" className={`${CTA_LIGHT} relative mt-9 !px-9 !py-4 !text-lg`} arrow={20} />
          </div>
        </section>
      </main>

      <footer className="px-5 py-8 text-sm text-jh-mute">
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
