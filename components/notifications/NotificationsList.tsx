import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { NotificationRow } from "@/lib/server/repositories/notifications.repository";
import { MarkReadButton } from "./MarkReadButton";
import styles from "./notifications.module.css";

export type NotificationsListProps = {
  notifications: NotificationRow[];
  unreadCount: number;
  backHref: string;
  emptyActionHref: string;
  emptyActionLabel: string;
};

function formatType(type: string): string {
  switch (type) {
    case "application_submitted":
      return "New application";
    case "message_received":
      return "New message";
    case "verification_approved":
      return "Verification approved";
    case "verification_rejected":
      return "Verification rejected";
    default:
      return "Notification";
  }
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function NotificationsList({
  notifications,
  unreadCount,
  backHref,
  emptyActionHref,
  emptyActionLabel,
}: NotificationsListProps) {
  return (
    <div className={styles.main}>
      <div className={styles.header}>
        <h1 className={styles.title}>Notifications</h1>
        <p className={styles.lead}>
          {unreadCount > 0
            ? `You have ${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}.`
            : "You are all caught up."}
        </p>
      </div>

      <section className={styles.section}>
        {notifications.length > 0 ? (
          <ul className={styles.list}>
            {notifications.map((n) => (
              <li key={n.id} className={n.read ? styles.item : styles.itemUnread}>
                <div className={styles.itemHeader}>
                  <span className={styles.itemType}>{formatType(n.type)}</span>
                  {!n.read ? <span className={styles.unreadBadge}>New</span> : null}
                  <span className={styles.itemDate}>{formatDate(n.created_at)}</span>
                </div>
                <span className={styles.itemTitle}>{n.title}</span>
                <span className={styles.itemBody}>{n.body}</span>
                {!n.read ? <MarkReadButton notificationId={n.id} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <h2 className={styles.emptyTitle}>No notifications yet</h2>
            <p className={styles.emptyText}>
              Updates about your activity will appear here.
            </p>
            <Link href={emptyActionHref} className={styles.emptyAction}>
              {emptyActionLabel}
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      <div className={styles.backLink}>
        <Link href={backHref}>
          <ArrowUpRight size={16} aria-hidden="true" />
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}