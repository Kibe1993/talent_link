import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { usersRepository, type UserRow } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { provisionAdminMetadata } from "../clerk";
import { log } from "../logger";
import { ErrValidation } from "../errors";

export interface ProvisionAdminInput {
  clerkUserId: string;
  email?: string;
}

export const provisioningService = {
  async provisionAdmin(principal: Principal, input: ProvisionAdminInput): Promise<UserRow> {
    if (!input.clerkUserId || input.clerkUserId.trim().length === 0) {
      throw ErrValidation;
    }

    const user = await withTransaction(async (tx) => {
      const upserted = await usersRepository.upsertFromWebhook(tx, input.clerkUserId, input.email ?? null);
      await userRolesRepository.insert(tx, upserted.id, "admin");
      return upserted;
    });

    try {
      await provisionAdminMetadata(input.clerkUserId, "admin");
    } catch (err) {
      log.warn("provisioning.metadata.failed", {
        clerkUserId: input.clerkUserId,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return user;
  },
};