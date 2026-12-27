import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Stop reminders — JobHackers", robots: { index: false, follow: false }, referrer: "same-origin" };

export default async function StopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { id } = await params, done = (await searchParams).done === "1";
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4 py-8">
      <div className="w-full max-w-sm">
        <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mx-auto mb-7" priority />
        <div className="card space-y-4 p-6">
          <h1 className="text-2xl">{done ? "Reminders stopped" : "Stop the reminders?"}</h1>
          <p className="text-sm text-jh-body">{done ? "You won't get any more reminders. Your invitation link still works until it expires." : "You won't get any more emails counting down to your invitation's last day. The invitation itself still works."}</p>
          {!done && <form method="post" action={`/api/invite/stop?page=1&id=${encodeURIComponent(id)}`}><button type="submit" className="btn-primary w-full">Stop reminders</button></form>}
        </div>
      </div>
    </div>
  );
}
