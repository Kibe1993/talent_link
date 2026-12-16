import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function CandidateVisibilityPage() {
  redirect("/candidate/settings");
}