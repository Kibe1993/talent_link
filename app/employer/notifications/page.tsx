import { redirect } from "next/navigation";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { NotificationsList } from "@/components/notifications/NotificationsList";
import { notificationsService } from "@/lib/server/services/notifications.service";

export const dynamic = "force-dynamic";

export default async function EmployerNotificationsPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const [notifications, unreadCount] = await Promise.all([
    notificationsService.listForUser(viewer!.id, 50, 0),
    notificationsService.countUnread(viewer!.id),
  ]);

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <NotificationsList
        notifications={notifications}
        unreadCount={unreadCount}
        backHref="/employer/dashboard"
        emptyActionHref="/employer/search"
        emptyActionLabel="Search talent"
      />
    </DashboardLayout>
  );
}