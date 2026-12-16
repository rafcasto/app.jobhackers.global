"use client";

import Link from "next/link";
import { ChevronRight, FilePlus, ListPlus, Sparkles } from "lucide-react";
import { Sheet } from "@/components/tracker/Sheet";
import { PIPELINE_HREF, WORKSPACE_HREF } from "@/lib/nav";
import { TRACK_PARAM } from "@/lib/shell/addJob";

// Add a job: people start from "I have a job", not from knowing which of three tools to pick. Each choice opens the
// flow that already exists — Evaluate a posting, New application, or the Pipeline's Add application sheet.
const CHOICES = [
  { href: "/pipeline/new", icon: Sparkles, title: "Evaluate fit", body: "Score a posting against your profile, so you know if it’s worth applying." },
  { href: WORKSPACE_HREF, icon: FilePlus, title: "Draft my application kit", body: "Form answers, cover letter, tailored CV and outreach messages — New application." },
  { href: `${PIPELINE_HREF}?${TRACK_PARAM}=1`, icon: ListPlus, title: "Just track it", body: "Add it to your pipeline by hand — a referral, a recruiter’s email, an offline lead. Evaluate later." },
] as const;

export default function AddJobChooser({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Add a job" description="What do you want to do with it?" onClose={onClose} size="md">
      <ul className="space-y-2">
        {CHOICES.map(({ href, icon: Icon, title, body }) => (
          <li key={href}>
            <Link href={href} onClick={onClose} className="flex items-center gap-3 rounded-sm border border-jh-line bg-white p-4 transition-colors duration-200 ease-out hover:border-jh-line-2 hover:bg-jh-mist/60">
              <Icon className="h-5 w-5 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-ui font-semibold text-jh-ink">{title}</span>
                <span className="block text-sm text-jh-mute">{body}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-jh-mute-2" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
