"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import EntryHeader from "@/components/access/EntryHeader";
import { AlreadyMemberCard, DeadInviteCard, RegisterCard, StopRemindersCard } from "@/components/access/InviteCards";
import LoginCard, { type LoginMode } from "@/components/access/LoginCard";
import { CheckFailedCard, CheckingCard, DeadLinkCard, NewPasswordCard } from "@/components/access/PasswordCards";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar } from "@/components/shell/MobileChrome";
import SectionTabs from "@/components/shell/SectionTabs";
import SidebarAction from "@/components/shell/SidebarAction";
import { TextProvider, useSay } from "@/components/text/TextProvider";
import { INVITE_PROBLEM } from "@/lib/access/invites";
import { ADD_JOB_LABEL, NAV, SETTINGS_LABEL, sidebarItems, tabItems } from "@/lib/nav";
import { tabKey } from "@/lib/text/keys";
import { sayPhone, sayRows } from "@/lib/text/menu";
import type { TextMap } from "@/lib/text/types";

const noop = () => {};
const Drawing = () => <p className="animate-pulse p-6 text-sm text-jh-mute">Loading…</p>;
const StepPreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.StepPreview), { loading: Drawing });
const SectionPreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.SectionPreview), { loading: Drawing });
const SamplePreview = dynamic(() => import("@/components/editor/ScreenPreview").then((m) => m.SamplePreview), { loading: Drawing });
const LandingPreview = dynamic(() => import("@/components/editor/LandingPreview"), { loading: Drawing });

// The real screens, drawn with this wording and switched off. `transform` keeps the fixed-position pieces
// inside the frame. The home page is drawn at desktop width and shrunk; on a phone it is the phone layout.
export default function TextPreview({ textKey, text }: { textKey: string; text: TextMap }) {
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
  if (!/^(menu|login|invite|password)\./.test(textKey)) return <TextProvider text={text}><SamplePreview textKey={textKey} /></TextProvider>;
  return (
    <TextProvider text={text}>
      <div inert className="overflow-hidden rounded-md border border-jh-line bg-jh-paper">
        {textKey.startsWith("login.") ? <LoginPreview textKey={textKey} />
          : /^(invite|password)\./.test(textKey) ? <div className="grid place-items-center px-4 py-8"><div className="w-full max-w-sm"><EntryHeader /><EntryCard textKey={textKey} /></div></div>
          : textKey.startsWith("menu.tab.") ? <div className="px-5 pt-6 md:px-6"><SectionTabs path={NAV.flatMap((s) => s.tabs ?? []).find((t) => tabKey(t.key) === textKey)?.href} /></div>
          : textKey.startsWith("menu.phone.") ? <PhonePreview /> : <SidebarPreview />}
      </div>
    </TextProvider>
  );
}

function SidebarPreview() {
  const say = useSay();
  const brand = <span className="flex items-center gap-2"><Image src="/logo-hand.png" alt="" width={28} height={28} aria-hidden /><span className="font-display text-base font-bold text-jh-ink">JobHackers</span></span>;
  return (
    <div className="relative h-[620px]" style={{ transform: "translateZ(0)" }}>
      <DesktopSidebar items={sayRows(sidebarItems("/today"), say)} brand={brand} onSignOut={noop} settingsLabel={say("menu.settings", SETTINGS_LABEL)} action={<SidebarAction label={say("menu.add-job", ADD_JOB_LABEL)} />} />
    </div>
  );
}

function PhonePreview() {
  const say = useSay();
  return <div className="relative mx-auto h-[120px] max-w-[390px]" style={{ transform: "translateZ(0)" }}><BottomTabBar items={sayPhone(tabItems("/today"), say)} /></div>;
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
