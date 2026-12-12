import { withTransaction } from "../db";
import { webhookEventsRepository } from "../repositories/webhook-events.repository";
import { usersRepository, type UserRow } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { ErrDuplicateEvent } from "../errors";

export interface ClerkEvent {
  svixId: string;
  eventType: string;
  clerkUserId: string;
  email: string | null;
}

export const webhooksService = {
  async applyClerkEvent(event: ClerkEvent): Promise<void> {
    await withTransaction(async (tx) => {
      const inserted = await webhookEventsRepository.markProcessed(tx, event.svixId, event.eventType);
      if (!inserted) {
        throw ErrDuplicateEvent;
      }

      if (event.eventType === "user.deleted") {
        await usersRepository.markDeleted(event.clerkUserId);
        return;
      }

      const existingUser = await usersRepository.findByClerkId(event.clerkUserId);
      if (existingUser?.status === "deleted") {
        return;
      }

      const user = await usersRepository.upsertFromWebhook(tx, event.clerkUserId, event.email);

      if (event.eventType === "user.created" || event.eventType === "user.updated") {
        const currentRoles = await userRolesRepository.findByUserId(user.id);
        if (currentRoles.length === 0 && user.email) {
          await userRolesRepository.insert(tx, user.id, "candidate");
        }
      }
    });
  },
};