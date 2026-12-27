"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

/** On the public home page: a member who is already signed in goes straight to Today. Visitors (and crawlers) stay. */
export default function SignedInRedirect() {
  const { user, loading, isMember } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && user && isMember) router.replace("/today"); }, [user, loading, isMember, router]);
  return null;
}
