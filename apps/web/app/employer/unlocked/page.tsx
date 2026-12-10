import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { EmployerComing } from "@/components/employer-coming";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerUnlockedPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  return (
    <DashboardShell items={EMPLOYER_NAV} name={viewer!.name}>
      <EmployerComing
        title="Unlocked Contacts"
        description="Candidates whose contact details you have unlocked through your access package."
        icon={KeyRound}
      />
    </DashboardShell>
  );
}