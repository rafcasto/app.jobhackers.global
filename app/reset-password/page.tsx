import type { Metadata } from "next";
import EntryHeader from "@/components/access/EntryHeader";
import ResetPasswordForm from "@/components/access/ResetPasswordForm";

// The code is in the address: keep it out of search engines and out of the Referer header.
export const metadata: Metadata = { title: "Choose a new password — JobHackers", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Where the link in the reset email lands, and Firebase's own if its action URL points here.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { mode, oobCode } = await searchParams;
  const code = typeof oobCode === "string" && (mode === undefined || mode === "resetPassword") ? oobCode : "";
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4 py-8">
      <div className="w-full max-w-sm">
        <EntryHeader />
        <ResetPasswordForm code={code} />
      </div>
    </div>
  );
}
