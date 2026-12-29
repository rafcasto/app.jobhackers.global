import type { Metadata } from "next";
import EntryHeader from "@/components/access/EntryHeader";
import { DeadInviteCard } from "@/components/access/InviteCards";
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
        <EntryHeader />
        {state === "pending" ? <RegisterForm token={token} /> : <DeadInviteCard problem={INVITE_PROBLEM[state]} />}
      </div>
    </div>
  );
}
