import { redirect } from "next/navigation";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { NotificationsList } from "@/components/notifications/NotificationsList";
import { notificationsService } from "@/lib/server/services/notifications.service";

export const dynamic = "force-dynamic";

export default async function CandidateNotificationsPage() {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const [notifications, unreadCount] = await Promise.all([
    notificationsService.listForUser(viewer!.id, 50, 0),
    notificationsService.countUnread(viewer!.id),
  ]);

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <NotificationsList
        notifications={notifications}
        unreadCount={unreadCount}
        backHref="/candidate/dashboard"
        emptyActionHref="/candidate/jobs"
        emptyActionLabel="Browse jobs"
      />
    </DashboardLayout>
  );
}