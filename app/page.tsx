import type { Metadata } from "next";
import SignedInRedirect from "@/components/legal/SignedInRedirect";
import { Closing, EmailUse, Faq, Features, Footer, Hero, HowItWorks, Stories, TopBar } from "@/components/landing/Landing";
import { LEGAL } from "@/lib/legal";
import { publishedText } from "@/lib/server/siteText";
import { LANDING_TEXT } from "@/lib/text/landing";
import { sayFrom, textOf } from "@/lib/text/types";

export const metadata: Metadata = {
  title: `${LEGAL.product} — the job-search workspace for JobHackers Global members`,
  description: `${LEGAL.product} finds roles that fit, tracks every application and follow-up, and helps you write CVs, cover letters and follow-ups — you decide and you press send.`,
};

// The public home page. Gmail is the only mailbox offered today, so it is the only one named here. Visitors, and the
// Google app reviewers, see what JobHackers is, how it uses a connected mailbox (#email), and the links to the Privacy
// Policy and Terms — the OAuth consent screen points here. Signed-in members are sent on to Today.
export default async function Home() {
  const t = textOf(LANDING_TEXT, sayFrom(await publishedText()));
  return (
    <div className="relative min-h-screen overflow-x-clip bg-jh-mist text-jh-body">
      <SignedInRedirect />
      <div aria-hidden className="lp-dome pointer-events-none absolute inset-x-0 top-0 h-[860px]" />
      <TopBar t={t} />
      <main className="relative">
        <Hero t={t} />
        <HowItWorks t={t} />
        <Features t={t} />
        <Stories t={t} />
        <EmailUse />
        <Faq t={t} />
        <Closing t={t} />
      </main>
      <Footer />
    </div>
  );
}
