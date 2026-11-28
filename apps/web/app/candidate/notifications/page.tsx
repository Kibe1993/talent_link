import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function CandidateNotificationsPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  return (
    <CandidateComing
      title="Notifications"
      description="Verification updates, employer interest indicators, profile maintenance reminders, and payment confirmations."
      icon={Bell}
    />
  );
}