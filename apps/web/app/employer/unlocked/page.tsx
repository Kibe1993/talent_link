import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { EmployerComing } from "@/components/employer-coming";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerUnlockedPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer" };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <EmployerComing
        title="Unlocked Contacts"
        description="Candidates whose contact details you have unlocked through your access package."
        icon={KeyRound}
      />
    </DashboardLayout>
  );
}