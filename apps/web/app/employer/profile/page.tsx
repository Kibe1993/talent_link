import { redirect } from "next/navigation";
import { EmployerProfileView } from "@/components/EmployerProfileView";
import shell from "@/components/shell.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerProfilePage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }
  const profile = await marketplace.employerProfile(viewer!.id);
  const dashboardUser: DashboardUser = { name: profile?.organization ?? viewer!.name, role: "employer" };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <EmployerProfileView
          organization={profile?.organization ?? ""}
          county={profile?.county ?? ""}
          about={profile?.about ?? ""}
          details={profile?.details ?? null}
          userId={viewer!.id}
        />
      </div>
    </DashboardLayout>
  );
}
