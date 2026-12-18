"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sectionTabs } from "@/lib/nav";

// Section tabs: the pages one sidebar row groups (Artefacts = your sources | the files made from them), shown above the
// page. Same look as Segmented (white active pill on a mist track) but they are links, so every page keeps its URL.
export default function SectionTabs() {
  const pathname = usePathname();
  const found = sectionTabs(pathname);
  if (!found) return null;
  return (
    <nav aria-label={found.section.label} className="mb-6 -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <div className="inline-flex rounded-sm bg-jh-mist p-1">
        {found.tabs.map(({ key, label, href, icon: Icon, active, groupStart }) => (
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
