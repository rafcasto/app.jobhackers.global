import { redirect } from "next/navigation";

// Schedule & scoring moved under Profile › Target companies.
export default function Page() { redirect("/profile/target-companies?section=schedule"); }
