import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { EmployerComing } from "@/components/employer-coming";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function EmployerNotificationsPage() {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  return (
    <EmployerComing
      title="Notifications"
      description="Payment confirmations, candidate activity, and platform updates."
      icon={Bell}
    />
  );
}