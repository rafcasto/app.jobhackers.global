"use client";

import dynamic from "next/dynamic";
import EntryHeader from "@/components/access/EntryHeader";
import { AlreadyMemberCard, DeadInviteCard, RegisterCard, StopRemindersCard } from "@/components/access/InviteCards";
import LoginCard, { type LoginMode } from "@/components/access/LoginCard";
import { CheckFailedCard, CheckingCard, DeadLinkCard, NewPasswordCard } from "@/components/access/PasswordCards";
import SnapshotPreview, { hasSnapshots } from "@/components/editor/SnapshotPreview";
import { TextProvider } from "@/components/text/TextProvider";
import { INVITE_PROBLEM } from "@/lib/access/invites";
import type { TextMap } from "@/lib/text/types";

const noop = () => {};
const Drawing = () => <p className="animate-pulse p-6 text-sm text-jh-mute">Loading…</p>;
const StepPreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.StepPreview), { loading: Drawing });
const SectionPreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.SectionPreview), { loading: Drawing });
const SamplePreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.SamplePreview), { loading: Drawing });
const LandingPreview = dynamic(() => import("@/components/editor/LandingPreview"), { loading: Drawing });

// The real screens, drawn with this wording and switched off. The menu has its own editor (MenuEditor). The home page is drawn at desktop width and shrunk; on a phone it is the phone layout.
/** `stop`: the page being edited. `onPick`: click a text in the preview to edit it. */
export default function TextPreview({ textKey, text, stop, onPick }: { textKey: string; text: TextMap; stop?: string; onPick?: (key: string) => void }) {
  if (stop && hasSnapshots(stop)) return <SnapshotPreview stop={stop} textKey={textKey} text={text} onPick={onPick} fallback={<Drawn textKey={textKey} text={text} />} />;
  return <Drawn textKey={textKey} text={text} />;
}

function Drawn({ textKey, text }: { textKey: string; text: TextMap }) {
  if (textKey.startsWith("landing.")) return (
    <TextProvider text={text}>
      <div className="overflow-x-auto rounded-md border border-jh-line"><div inert className="lg:w-[1200px] lg:[zoom:0.43]"><LandingPreview textKey={textKey} /></div></div>
    </TextProvider>
  );
  if (/^(steps|pages|sections)\./.test(textKey)) return (
    <TextProvider text={text}>
      <div className="overflow-x-auto rounded-md border border-jh-line bg-jh-paper"><div inert className="lg:w-[900px] lg:[zoom:0.57]">{textKey.startsWith("steps.") ? <StepPreview textKey={textKey} /> : <SectionPreview key={textKey} textKey={textKey} />}</div></div>
    </TextProvider>
  );
  if (!/^(login|invite|password)\./.test(textKey)) return <TextProvider text={text}><SamplePreview textKey={textKey} /></TextProvider>;
  return (
    <TextProvider text={text}>
      <div inert className="overflow-hidden rounded-md border border-jh-line bg-jh-paper">
        {textKey.startsWith("login.") ? <LoginPreview textKey={textKey} />
          : <div className="grid place-items-center px-4 py-8"><div className="w-full max-w-sm"><EntryHeader /><EntryCard textKey={textKey} /></div></div>}
      </div>
    </TextProvider>
  );
}

/** The state of the page this text shows in. */
function EntryCard({ textKey }: { textKey: string }) {
  const is = (prefix: string) => textKey.startsWith(prefix);
  if (is("invite.member")) return <AlreadyMemberCard email="alex@example.com" onSignOut={noop} />;
  if (is("invite.dead")) return <DeadInviteCard problem={INVITE_PROBLEM.expired} />;
  if (is("invite.stop")) return <StopRemindersCard id="" done={is("invite.stopped")} />;
  if (is("invite.")) return <RegisterCard email="" password="" busy={textKey === "invite.busy"} err={null} onEmail={noop} onPassword={noop} onSubmit={noop} onGoogle={noop} />;
  if (textKey === "password.checking") return <CheckingCard />;
  if (is("password.failed")) return <CheckFailedCard onRetry={noop} />;
  if (is("password.dead")) return <DeadLinkCard />;
  return <NewPasswordCard email="alex@example.com" password="" show={textKey === "password.hide"} busy={textKey === "password.busy"} err={null} onPassword={noop} onShow={noop} onSubmit={noop} />;
}

function LoginPreview({ textKey }: { textKey: string }) {
  const mode: LoginMode = /^login\.(reset|sent)/.test(textKey) ? "reset" : "signin";
  return (
    <div className="grid place-items-center px-4 py-8">
      <LoginCard mode={mode} sent={textKey.startsWith("login.sent")} busy={textKey === "login.busy"} notice={null} email={textKey.startsWith("login.sent") ? "alex@example.com" : ""} password=""
        onEmail={noop} onPassword={noop} onSubmit={noop} onGoogle={noop} onMode={noop} onAgain={noop} />
    </div>
  );
}
