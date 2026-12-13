import { notificationsRepository, type NotificationRow } from "../repositories/notifications.repository";
import { log } from "../logger";
import { emailService } from "../email/service";

export type NotificationEventType =
  | "application_submitted"
  | "application_confirmation"
  | "message_received"
  | "verification_approved"
  | "verification_rejected";

export interface NotificationEvent {
  recipientId: string;
  type: NotificationEventType;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
  emailContext?: Record<string, unknown>;
}

export const notificationsService = {
  async notify(event: NotificationEvent): Promise<void> {
    try {
      const exists = await notificationsRepository.existsByEvent(
        event.recipientId,
        event.type,
        event.entityId ?? null,
      );
      if (exists) {
        log.info("notification.dedup", { type: event.type, recipientId: event.recipientId });
        return;
      }

      await notificationsRepository.create(null, {
        recipientId: event.recipientId,
        type: event.type,
        title: event.title,
        body: event.body,
        entityType: event.entityType ?? null,
        entityId: event.entityId ?? null,
      });

      log.info("notification.created", { type: event.type, recipientId: event.recipientId });

      if (event.emailContext) {
        await emailService.sendForNotification(event.type, event.recipientId, event.emailContext);
      }
    } catch (err) {
      log.warn("notification.create_failed", {
        type: event.type,
        recipientId: event.recipientId,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async listForUser(userId: string, limit: number = 20, offset: number = 0): Promise<NotificationRow[]> {
    return notificationsRepository.listForUser(userId, limit, offset);
  },

  async markRead(id: string, userId: string): Promise<void> {
    await notificationsRepository.markRead(id, userId);
  },

  async countUnread(userId: string): Promise<number> {
    return notificationsRepository.countUnread(userId);
  },
};