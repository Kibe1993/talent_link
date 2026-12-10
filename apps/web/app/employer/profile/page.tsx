import { redirect } from "next/navigation";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import shell from "@/components/shell.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerProfilePage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }
  const profile = await marketplace.employerProfile(viewer!.id);
  return (
    <DashboardShell items={EMPLOYER_NAV} name={profile?.organization ?? viewer!.name}>
      <div className={shell.page}>
      <h1 className={shell.title}>Edit your company</h1>
      <p className={shell.lead}>Updating the company profile does not change your subscription.</p>
      <EmployerOnboarding
        organization={profile?.organization ?? ""}
        county={profile?.county ?? ""}
        about={profile?.about ?? ""}
        details={profile?.details ?? null}
        userId={viewer!.id}
      />
      </div>
    </DashboardShell>
  );
}
