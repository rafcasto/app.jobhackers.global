"use client";

import Image from "next/image";
import { useText } from "@/components/text/TextProvider";
import { LOGIN_TEXT } from "@/lib/text/login";

/** The logo and the line under it: the sign-in, invitation and new-password pages. */
export default function EntryHeader() {
  const t = useText(LOGIN_TEXT);
  return (
    <div className="mb-7 flex flex-col items-center">
      <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mb-4" priority />
      <p className="text-sm text-jh-mute">{t("login.tagline")}</p>
    </div>
  );
}
