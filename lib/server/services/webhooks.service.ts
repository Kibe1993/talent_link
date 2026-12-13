import { withTransaction } from "../db";
import { webhookEventsRepository } from "../repositories/webhook-events.repository";
import { usersRepository, type UserRow } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { syncRoleMetadataBestEffort } from "../clerk";
import { ErrDuplicateEvent, ErrEmailConflict, DomainError } from "../errors";
import { log } from "../logger";

export interface ClerkEvent {
  svixId: string;
  eventType: string;
  clerkUserId: string;
  email: string | null;
  publicRole: unknown;
  unsafeRole: unknown;
}

function validateRole(value: unknown): "candidate" | "employer" | null {
  if (value === "candidate" || value === "employer") return value;
  return null;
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

      let user;
      try {
        user = await usersRepository.upsertFromWebhook(tx, event.clerkUserId, event.email);
      } catch (err) {
        if (err === ErrEmailConflict || (err instanceof DomainError && err.code === "email_conflict")) {
          log.warn("upsert.email_conflict", { clerkUserId: event.clerkUserId, email: event.email });

          if (event.email) {
            const conflictingUser = await usersRepository.findByEmail(event.email);
            if (conflictingUser && conflictingUser.clerk_user_id !== event.clerkUserId) {
              if (conflictingUser.status === "deleted") {
                log.info("upsert.email_reconcile_deleted", {
                  clerkUserId: event.clerkUserId,
                  conflictingClerkId: conflictingUser.clerk_user_id,
                  conflictingId: conflictingUser.id,
                });
                await usersRepository.clearEmail(tx, conflictingUser.id);
                user = await usersRepository.upsertFromWebhook(tx, event.clerkUserId, event.email);
              } else {
                log.error("upsert.email_conflict_active", {
                  clerkUserId: event.clerkUserId,
                  conflictingClerkId: conflictingUser.clerk_user_id,
                  conflictingId: conflictingUser.id,
                  conflictingStatus: conflictingUser.status,
                  email: event.email,
                });
                return;
              }
            } else {
              return;
            }
          } else {
            return;
          }
        } else {
          throw err;
        }
      }

      if (event.eventType === "user.created" || event.eventType === "user.updated") {
        const currentRoles = await userRolesRepository.findByUserId(user.id);

        const publicRole = validateRole(event.publicRole);
        const unsafeRole = validateRole(event.unsafeRole);

        const role = publicRole ?? unsafeRole;

        if (role) {
          if (currentRoles.length === 0) {
            await userRolesRepository.insert(tx, user.id, role);
            log.info("webhook.role.assigned", {
              clerkUserId: event.clerkUserId,
              role,
              source: publicRole ? "public_metadata" : "unsafe_metadata",
            });
            if (!publicRole) {
              await syncRoleMetadataBestEffort(event.clerkUserId, role);
            }
          } else if (!currentRoles.includes(role)) {
            log.info("webhook.role.preserved", {
              clerkUserId: event.clerkUserId,
              existingRoles: currentRoles,
              skippedRole: role,
            });
          }
        } else if (currentRoles.length === 0) {
          log.info("webhook.role.pending", {
            clerkUserId: event.clerkUserId,
            reason: "no_valid_role_in_metadata",
          });
        }
      }
    });
  },
};