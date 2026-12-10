import { redirect } from "next/navigation";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";
import { NotificationsList } from "@/components/notifications/NotificationsList";
import { notificationsService } from "@/lib/server/services/notifications.service";

export const dynamic = "force-dynamic";

export default async function CandidateNotificationsPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const [notifications, unreadCount] = await Promise.all([
    notificationsService.listForUser(viewer!.id, 50, 0),
    notificationsService.countUnread(viewer!.id),
  ]);

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <NotificationsList
        notifications={notifications}
        unreadCount={unreadCount}
        backHref="/candidate/dashboard"
        emptyActionHref="/candidate/jobs"
        emptyActionLabel="Browse jobs"
      />
    </DashboardShell>
  );
}