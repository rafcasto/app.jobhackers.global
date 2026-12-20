"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, FilePlus, Lightbulb, ListPlus, Sparkles } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { useAuth } from "@/components/AuthProvider";
import { EXPLORE_HREF, PIPELINE_HREF, WORKSPACE_HREF } from "@/lib/nav";
import { TRACK_PARAM } from "@/lib/shell/addJob";
import { todayISO } from "@/lib/pipeline/cadence";
import { addPitch } from "@/lib/pipeline/pitchWrites";

// Add a job: people start from "I have a job", not from knowing which of three tools to pick. Each choice opens the
// flow that already exists — Evaluate a posting, New application, or the Pipeline's Add application sheet. The fourth,
// Pitch a role, adds a create-a-role pitch (no posting) to Triage, where Evaluate runs career-ops' gambit.
const CHOICES = [
  { href: "/pipeline/new", icon: Sparkles, title: "Evaluate fit", body: "Score a posting against your profile, so you know if it’s worth applying." },
  { href: WORKSPACE_HREF, icon: FilePlus, title: "Draft my application kit", body: "Form answers, cover letter, tailored CV and outreach messages — New application." },
  { href: `${PIPELINE_HREF}?${TRACK_PARAM}=1`, icon: ListPlus, title: "Just track it", body: "Add it to your pipeline by hand — a referral, a recruiter’s email, an offline lead. Evaluate later." },
] as const;

const row = "flex w-full items-center gap-3 rounded-sm border border-jh-line bg-white p-4 text-left transition-colors duration-200 ease-out hover:border-jh-line-2 hover:bg-jh-mist/60";

export default function AddJobChooser({ onClose }: { onClose: () => void }) {
  const [pitching, setPitching] = useState(false);
  if (pitching) return <PitchForm onClose={onClose} onBack={() => setPitching(false)} />;
  return (
    <Sheet title="Add a job" description="What do you want to do with it?" onClose={onClose} size="md">
      <ul className="space-y-2">
        {CHOICES.map(({ href, icon: Icon, title, body }) => (
          <li key={href}>
            <Link href={href} onClick={onClose} className={row}>
              <Icon className="h-5 w-5 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-ui font-semibold text-jh-ink">{title}</span>
                <span className="block text-sm text-jh-mute">{body}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-jh-mute-2" aria-hidden />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setPitching(true)} className={row}>
            <Lightbulb className="h-5 w-5 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-ui font-semibold text-jh-ink">Pitch a role (no posting)</span>
              <span className="block text-sm text-jh-mute">A role a company needs but hasn&rsquo;t posted. Lands in Triage; Evaluate runs the gambit.</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-jh-mute-2" aria-hidden />
          </button>
        </li>
      </ul>
    </Sheet>
  );
}

/** Company and role idea → a pitch row in Triage (Inbox): no URL, no quick score. */
function PitchForm({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    if (!user?.uid || !company.trim()) return;
    setBusy(true); setError(null);
    try { await addPitch(user.uid, { company, role, today: todayISO() }); onClose(); router.push(EXPLORE_HREF); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't add the pitch."); setBusy(false); }
  }
  return (
    <Sheet title="Pitch a role" description="A role the company hasn't posted. It lands in Triage; Evaluate researches the company and scores the pitch." onClose={onClose} onBack={onBack} size="md"
      footer={<SheetFooter primary={{ label: "Add to Triage", form: "pitch-form", busy, busyLabel: "Adding…", disabled: !company.trim() }} secondary={{ label: "Back", onClick: onBack }} />}>
      <form id="pitch-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div><label className="label" htmlFor="pitch-company">Company</label><input id="pitch-company" className="field h-11 py-0" value={company} onChange={(e) => setCompany(e.target.value)} required autoFocus placeholder="Who you'd pitch" /></div>
        <div><label className="label" htmlFor="pitch-role">Role idea</label><input id="pitch-role" className="field h-11 py-0" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Optional — the gambit proposes one if you leave it blank" /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
