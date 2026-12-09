import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SignedInRedirect from "@/components/legal/SignedInRedirect";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${LEGAL.product} — the job-search workspace for JobHackers Global members`,
  description: `${LEGAL.product} finds roles that fit, tracks every application and follow-up, and helps you write CVs, cover letters and follow-ups — you decide and you press send.`,
};

// The public home page. Visitors, and the Google and Microsoft app reviewers, see what JobHackers is, how it uses a
// connected mailbox, and the links to the Privacy Policy and Terms — the OAuth consent screen points here. Signed-in
// members are sent on to Today. Server-rendered so it reads without JavaScript.
const FEATURES: { title: string; body: string }[] = [
  { title: "Find roles that fit", body: "Scan the careers pages and job boards you track, filtered by your target roles, location and dealbreakers, and scored against your profile." },
  { title: "Track every application", body: "One pipeline from first look to offer, with AI-assisted evaluations, tailored CVs, cover letters and interview prep built from your own documents." },
  { title: "Never miss a follow-up", body: "A follow-up schedule for each application tells you who to nudge and when. Draft the message, review it, send it." },
  { title: "Spot every reply", body: "Connect your mailbox and replies from recruiters and hiring managers show up next to the application, ready for you to act on." },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-jh-paper text-jh-body">
      <SignedInRedirect />
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6">
        <Link href="/" className="flex items-center gap-3" aria-label={`${LEGAL.product} home`}>
          <Image src="/logo-hand.png" alt="" width={32} height={32} aria-hidden priority />
          <span className="font-display text-lg font-semibold text-jh-ink">{LEGAL.product}</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/privacy" className="link text-sm">Privacy Policy</Link>
          <Link href="/login" className="btn-primary btn-sm">Sign in</Link>
        </nav>
      </header>

      <main className="mx-auto max-w-4xl px-5">
        <section className="py-12 sm:py-16">
          <p className="label mb-3">For JobHackers Global members</p>
          <h1 className="max-w-2xl text-4xl sm:text-5xl">{LEGAL.product}: apply better to fewer.</h1>
          <p className="mt-5 max-w-2xl text-lg text-jh-mute">{LEGAL.product} is a job-search workspace. It finds roles that match you, tracks every application and follow-up, and helps you write CVs, cover letters and messages. Nothing happens without you: you decide every application and press send on every message.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/login" className="btn-primary">Sign in or create an account</Link>
            <a href="#email" className="btn-secondary">How we use your email</a>
          </div>
        </section>

        <section aria-labelledby="h-features" className="py-8">
          <h2 id="h-features" className="sr-only">What {LEGAL.product} does</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.title} className="card p-5">
                <h3 className="font-display text-[17px] font-semibold text-jh-ink">{f.title}</h3>
                <p className="mt-2 text-sm text-jh-body">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="email" aria-labelledby="h-email" className="scroll-mt-6 py-10">
          <h2 id="h-email" className="text-2xl">Connecting Gmail or Outlook</h2>
          <div className="mt-4 max-w-2xl space-y-3">
            <p>Connecting a mailbox is optional. If you link Gmail, Outlook or another mailbox, {LEGAL.product} uses it for two things only:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li><strong>Sending your follow-ups.</strong> When you press Send on a message you wrote and reviewed, it goes from your own address to the recipient you chose. {LEGAL.product} never sends email on its own or in bulk.</li>
              <li><strong>Spotting replies.</strong> It looks for replies in the threads you started, mail to or from the contacts you saved, and hiring mail — like an interview invite — from companies you applied to, so each reply appears next to its application. Only those messages are kept; the rest of your mailbox isn&rsquo;t stored.</li>
            </ul>
            <p>Your email is never sold, never used for advertising and never used to train AI models. You can disconnect at any time, and access is removed immediately. Details are in our <Link href="/privacy#email" className="link">Privacy Policy</Link>.</p>
            <p className="text-sm text-jh-mute">{LEGAL.product}&rsquo;s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" className="link text-sm" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          </div>
        </section>
      </main>

      <footer className="mx-auto mt-8 max-w-4xl border-t border-jh-line px-5 py-8 text-sm text-jh-mute">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
