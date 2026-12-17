import { NotificationsList } from "@/components/notifications/NotificationsList";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { getOptionalViewer } from "@/lib/marketplace/queries";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function EmployerNotificationsPanel({ viewer }: { viewer: Viewer }) {
  const [notifications, unreadCount] = await Promise.all([
    notificationsService.listForUser(viewer.id, 50, 0),
    notificationsService.countUnread(viewer.id),
  ]);

  return (
    <NotificationsList
      notifications={notifications}
      unreadCount={unreadCount}
      backHref="/profile"
      emptyActionHref="/profile?modal=search"
      emptyActionLabel="Search talent"
    />
  );
}