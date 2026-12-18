import { redirect } from "next/navigation";

// Portals (Companies & boards) moved under Profile › Target companies; old links and bookmarks land there, section kept.
export default async function Page({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const { section } = await searchParams;
  redirect(`/profile/target-companies${section ? `?section=${encodeURIComponent(section)}` : ""}`);
}
