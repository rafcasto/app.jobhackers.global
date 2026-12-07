import PreparationView from "@/components/pipeline/PreparationView";

// career-ops' web Preparation page (/output): every saved draft as a file; ?company=<slug> opens that company's.
export default async function Page({ searchParams }: { searchParams: Promise<{ company?: string | string[] }> }) {
  const { company } = await searchParams;
  const slug = typeof company === "string" ? company : null;
  return <PreparationView key={slug ?? ""} company={slug} />;
}
