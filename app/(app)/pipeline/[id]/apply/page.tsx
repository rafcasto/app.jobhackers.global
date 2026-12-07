import ApplyChecklistView from "@/components/pipeline/ApplyChecklistView";

// career-ops' web apply checklist (/pipeline/{n}/apply): everything you paste into the portal, in one place.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ApplyChecklistView id={decodeURIComponent(id)} />;
}
