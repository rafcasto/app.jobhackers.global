import LatexView from "@/components/pipeline/LatexView";

// career-ops' latex and latex-tex modes: a tailored CV as a .tex file, from cv.md or from your own .tex.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LatexView id={decodeURIComponent(id)} />;
}
