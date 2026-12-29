import type { Metadata } from "next";
import Image from "next/image";
import { StopRemindersCard } from "@/components/access/InviteCards";

export const metadata: Metadata = { title: "Stop reminders — JobHackers", robots: { index: false, follow: false }, referrer: "same-origin" };

export default async function StopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { id } = await params, done = (await searchParams).done === "1";
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4 py-8">
      <div className="w-full max-w-sm">
        <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mx-auto mb-7" priority />
        <StopRemindersCard id={id} done={done} />
      </div>
    </div>
  );
}
