"use client";

import Image from "next/image";
import LoginCard, { type LoginMode } from "@/components/access/LoginCard";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar } from "@/components/shell/MobileChrome";
import SectionTabs from "@/components/shell/SectionTabs";
import SidebarAction from "@/components/shell/SidebarAction";
import { TextProvider, useSay } from "@/components/text/TextProvider";
import { ADD_JOB_LABEL, NAV, SETTINGS_LABEL, sidebarItems, tabItems } from "@/lib/nav";
import { tabKey } from "@/lib/text/keys";
import { sayPhone, sayRows } from "@/lib/text/menu";
import type { TextMap } from "@/lib/text/types";

const noop = () => {};

// The real menu and sign-in page, drawn with this wording and switched off. `transform` keeps the fixed-position pieces
// inside the frame.
export default function TextPreview({ textKey, text }: { textKey: string; text: TextMap }) {
  return (
    <TextProvider text={text}>
      <div inert className="overflow-hidden rounded-md border border-jh-line bg-jh-paper">
        {textKey.startsWith("login.") ? <LoginPreview textKey={textKey} />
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

function LoginPreview({ textKey }: { textKey: string }) {
  const mode: LoginMode = /^login\.(reset|sent)/.test(textKey) ? "reset" : "signin";
  return (
    <div className="grid place-items-center px-4 py-8">
      <LoginCard mode={mode} sent={textKey.startsWith("login.sent")} busy={textKey === "login.busy"} notice={null} email={textKey.startsWith("login.sent") ? "alex@example.com" : ""} password=""
        onEmail={noop} onPassword={noop} onSubmit={noop} onGoogle={noop} onMode={noop} onAgain={noop} />
    </div>
  );
}
