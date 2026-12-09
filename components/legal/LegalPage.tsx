import Image from "next/image";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

// The frame for the public legal pages: logo, title, date, a table of contents, the sections, and links between them.
export interface LegalSection { id: string; title: string; body: React.ReactNode }

export default function LegalPage({ title, intro, sections, other }: { title: string; intro: React.ReactNode; sections: LegalSection[]; other: { href: string; label: string } }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-jh-body">
      <Link href="/login" className="mb-8 flex items-center gap-3">
        <Image src="/logo-hand.png" alt="" width={32} height={32} aria-hidden />
        <span className="font-display text-lg font-semibold text-jh-ink">{LEGAL.product}</span>
      </Link>
      <h1 className="mb-2">{title}</h1>
      <p className="mb-6 text-jh-mute">Last updated {LEGAL.updated}.</p>
      <div className="mb-8 space-y-3">{intro}</div>
      <nav aria-label="Contents" className="card mb-10 p-5">
        <p className="label mb-2">Contents</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="link text-sm">{s.title}</a></li>)}
        </ol>
      </nav>
      {sections.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-6">
          <h2 id={`${s.id}-h`} className="mt-10 mb-3 text-lg">{i + 1}. {s.title}</h2>
          <div className="space-y-3 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">{s.body}</div>
        </section>
      ))}
      <footer className="mt-12 flex flex-wrap gap-4 border-t border-jh-line pt-6 text-sm text-jh-mute">
        <Link href={other.href} className="link text-sm">{other.label}</Link>
        <Link href="/extension/privacy" className="link text-sm">Browser extension privacy</Link>
        <a href={`mailto:${LEGAL.contactEmail}`} className="link text-sm">{LEGAL.contactEmail}</a>
      </footer>
    </main>
  );
}
