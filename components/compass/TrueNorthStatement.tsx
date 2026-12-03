import Link from "next/link";
import { Navigation } from "lucide-react";
import { TRUE_NORTH_PLACEHOLDER, TRUE_NORTH_SECTION, trueNorthBlanks, type TrueNorthBlanks } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";

// The statement card — the only element on the portal that uses all three levers (dark, large, bold).
// One sentence, one template; each blank is a link to the section that fills it.
export default function TrueNorthStatement({ workbook }: { workbook: Workbook | null | undefined }) {
  const b = trueNorthBlanks(workbook);
  const Blank = ({ k }: { k: keyof TrueNorthBlanks }) => {
    const v = b[k]?.trim();
    return (
      <Link href={`/compass/true-north?section=${TRUE_NORTH_SECTION[k]}`} className={`italic underline-offset-4 decoration-white/30 hover:underline ${v ? "text-white" : "text-white/55"}`}>
        {v || TRUE_NORTH_PLACEHOLDER[k]}
      </Link>
    );
  };
  return (
    <section className="relative overflow-hidden rounded-xl bg-jh-ink px-6 py-6 text-white md:px-8 md:py-7" aria-label="True North statement">
      <Navigation className="pointer-events-none absolute -right-14 -top-10 h-60 w-60 text-white/5" strokeWidth={1} aria-hidden />
      <span className="eyebrow text-jh-mute-2">True North</span>
      <p className="goal-statement mt-3 relative">
        I&rsquo;m going for a <Blank k="seniority" /> <Blank k="role" /> role in <Blank k="industry" />, based in <Blank k="location" />, at <Blank k="salary" />, in a <Blank k="companyType" />.
      </p>
    </section>
  );
}
