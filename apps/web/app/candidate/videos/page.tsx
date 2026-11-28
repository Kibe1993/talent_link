import { redirect } from "next/navigation";
import { Video } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function CandidateVideosPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  return (
    <CandidateComing
      title="Video Introduction"
      description="Record a general video introduction or guided video responses to showcase your personality and communication skills."
      icon={Video}
    />
  );
}