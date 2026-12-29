"use client";

import { Closing, Faq, Features, Hero, HowItWorks, Stories, TopBar } from "@/components/landing/Landing";
import { useText } from "@/components/text/TextProvider";
import { LANDING_TEXT } from "@/lib/text/landing";

/** The home page's section this text sits in. */
export default function LandingPreview({ textKey }: { textKey: string }) {
  const t = useText(LANDING_TEXT);
  const section = textKey.split(".")[1];
  return (
    <div className="relative bg-jh-mist text-jh-body">
      {section === "how" ? <HowItWorks t={t} /> : section === "features" ? <Features t={t} /> : section === "stories" ? <Stories t={t} limit={6} />
        : section === "faq" ? <Faq t={t} open /> : section === "closing" ? <Closing t={t} />
        : <><div aria-hidden className="lp-dome pointer-events-none absolute inset-x-0 top-0 h-[860px]" /><TopBar t={t} /><div className="relative"><Hero t={t} /></div></>}
    </div>
  );
}
