import { redirect } from "next/navigation";
import { EyeOff } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function CandidateVisibilityPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  return (
    <CandidateComing
      title="Profile Visibility"
      description="Control whether your profile appears in employer search results. Profiles not updated for three months are automatically hidden."
      icon={EyeOff}
    />
  );
}