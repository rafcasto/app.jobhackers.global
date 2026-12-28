"use client";

import { useState } from "react";
import EmailsTab from "@/components/access/EmailsTab";
import InvitesTab from "@/components/access/InvitesTab";
import MembersTab from "@/components/access/MembersTab";
import ModelsTab from "@/components/access/ModelsTab";
import OutboundTab from "@/components/access/OutboundTab";
import UsageTab from "@/components/access/UsageTab";
import Segmented from "@/components/shell/Segmented";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
type Group = "people" | "analytics" | "models";
type People = "users" | "invites" | "emails";
type Analytics = "clicks" | "usage";

// Three areas by the question they answer: who is in, what happened and what it cost, what runs. Each area remembers
// its open view while the page is open.
export default function AdminView({ call, selfUid }: { call: Call; selfUid?: string }) {
  const [group, setGroup] = useState<Group>("people");
  const [people, setPeople] = useState<People>("users");
  const [analytics, setAnalytics] = useState<Analytics>("usage");
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="overflow-x-auto"><div className="w-max"><Segmented<Group> items={[{ key: "people", label: "User management" }, { key: "analytics", label: "Analytics" }, { key: "models", label: "Models" }]} value={group} onChange={setGroup} label="Admin areas" /></div></div>
        {group === "people" && <Segmented<People> size="sm" items={[{ key: "users", label: "Users" }, { key: "invites", label: "Invites" }, { key: "emails", label: "Emails" }]} value={people} onChange={setPeople} label="User management views" />}
        {group === "analytics" && <Segmented<Analytics> size="sm" items={[{ key: "clicks", label: "Clicks" }, { key: "usage", label: "Usage & cost" }]} value={analytics} onChange={setAnalytics} label="Analytics views" />}
      </div>
      {group === "people" && people === "users" && <MembersTab call={call} selfUid={selfUid} />}
      {group === "people" && people === "invites" && <InvitesTab call={call} />}
      {group === "people" && people === "emails" && <EmailsTab call={call} />}
      {group === "analytics" && analytics === "clicks" && <OutboundTab call={call} />}
      {group === "analytics" && analytics === "usage" && <UsageTab call={call} />}
      {group === "models" && <ModelsTab call={call} />}
    </div>
  );
}
