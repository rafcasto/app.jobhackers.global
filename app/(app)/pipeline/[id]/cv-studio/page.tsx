import CvStudioView from "@/components/pipeline/CvStudioView";

// career-ops' CV Studio (web /pipeline/[n]/cv-studio): one application's tailored CV, bullet by bullet.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CvStudioView id={decodeURIComponent(id)} />;
}
