"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSay } from "@/components/text/TextProvider";
import { sectionTabs } from "@/lib/nav";
import { rowKey } from "@/lib/text/keys";
import { sayTabs } from "@/lib/text/menu";

// Section tabs: the pages one sidebar row groups (Artefacts = your sources | the files made from them), shown above the
// page (`path`: the page to draw them for; the current one otherwise). Same look as Segmented (white active pill on a mist track) but they are links, so every page keeps its URL.
export default function SectionTabs({ path }: { path?: string }) {
  const pathname = usePathname();
  const say = useSay();
  const found = sectionTabs(path ?? pathname);
  if (!found) return null;
  return (
    <nav aria-label={say(rowKey(found.section.key), found.section.label)} className="mb-6 -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <div className="inline-flex rounded-sm bg-jh-mist p-1">
        {sayTabs(found.tabs, say).map(({ key, label, href, icon: Icon, active, groupStart }) => (
          <span key={key} className="inline-flex items-center">
          {groupStart && <span aria-hidden className="mx-1 h-5 w-px bg-jh-line-2" />}
          <Link href={href} aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xs px-3 py-1.5 font-display text-sm font-semibold transition-colors duration-200 ease-out
              ${active ? "bg-white text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}>
            <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            {label}
          </Link>
          </span>
        ))}
      </div>
    </nav>
  );
}
