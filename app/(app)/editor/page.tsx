"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import EditorView from "@/components/editor/EditorView";
import PageHeader from "@/components/shell/PageHeader";

// The text editor: reword what members read, in the app and in its emails. Editors and admins only; the server checks
// again on every call (app/api/editor/*).
export default function EditorPage() {
  const { isEditor, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !isEditor) router.replace("/today"); }, [loading, isEditor, router]);
  if (loading || !isEditor) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  return (
    <div className="space-y-6">
      <PageHeader title="Editor" intro="Change the words members read. How the app works stays the same." />
      <EditorView />
    </div>
  );
}
