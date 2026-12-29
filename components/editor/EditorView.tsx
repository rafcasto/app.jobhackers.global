"use client";

import { useState } from "react";
import EmailTab from "@/components/editor/EmailTab";
import TextTab from "@/components/editor/TextTab";
import Segmented from "@/components/shell/Segmented";
import { useApi } from "@/lib/access/useApi";

type Tab = "text" | "emails";

// Both tabs stay on the page, so moving between them loses no typing.
export default function EditorView() {
  const call = useApi();
  const [tab, setTab] = useState<Tab>("text");
  return (
    <div className="space-y-6">
      <Segmented<Tab> items={[{ key: "text", label: "App text" }, { key: "emails", label: "Emails" }]} value={tab} onChange={setTab} label="Editor" />
      <div hidden={tab !== "text"}><TextTab call={call} /></div>
      <div hidden={tab !== "emails"}><EmailTab call={call} /></div>
    </div>
  );
}
