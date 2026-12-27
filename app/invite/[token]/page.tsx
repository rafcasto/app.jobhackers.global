import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import RegisterForm from "@/components/access/RegisterForm";
import { INVITE_PROBLEM, inviteState } from "@/lib/access/invites";
import { readInvite } from "@/lib/server/invites";

// The token is in the address: keep it out of search engines and out of the Referer header.
export const metadata: Metadata = { title: "Your invitation — JobHackers", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Where an invitation link lands, and the only page that creates accounts. It never says which address was invited, so
// a forwarded link doesn't tell its reader what to type.
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await readInvite(token);
  const state = invite ? inviteState(invite) : "unknown";
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center">
          <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mb-4" priority />
          <p className="text-sm text-jh-mute">Apply better to fewer.</p>
        </div>
        {state === "pending" ? <RegisterForm token={token} /> : (
          <div className="card space-y-4 p-6">
            <h1 className="text-2xl">This link can&rsquo;t be used</h1>
            <p className="text-sm text-jh-body">{INVITE_PROBLEM[state]}</p>
            <Link href="/login" className="btn-secondary w-full">Sign in</Link>
          </div>
        )}
      </div>
    </div>
  );
}
