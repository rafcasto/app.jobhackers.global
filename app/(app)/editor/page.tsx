"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import EditorView from "@/components/editor/EditorView";
import PageHeader from "@/components/shell/PageHeader";
import { TODAY_HREF } from "@/lib/nav";
import { setEditMode } from "@/lib/shell/editMode";

// The text editor: reword what members read, in the app and in its emails. Editors and admins only; the server checks
// again on every call (app/api/editor/*).
export default function EditorPage() {
  const { isEditor, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !isEditor) router.replace("/today"); }, [loading, isEditor, router]);
  if (loading || !isEditor) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  return (
    <div className="space-y-6">
      <PageHeader title="Editor" intro="Change the words members read. How the app works stays the same."
        actions={<button type="button" className="btn-secondary btn-sm" onClick={() => { setEditMode(true); router.push(TODAY_HREF); }}>Edit Today and the menu in place</button>} />
      <EditorView />
    </div>
  );
}
