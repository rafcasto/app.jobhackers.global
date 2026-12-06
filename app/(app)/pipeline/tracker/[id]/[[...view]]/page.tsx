import ApplicationPage from "@/components/pipeline/ApplicationPage";

// One application as a page: /pipeline/tracker/{id}[/evaluation[/run] | /kit[/{tool}] | /interview[/{tool}] | /edit].
export default async function Page({ params }: { params: Promise<{ id: string; view?: string[] }> }) {
  const { id, view } = await params;
  return <ApplicationPage id={decodeURIComponent(id)} view={view ?? []} />;
}
