import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { usersRepository, type UserRow } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { provisionAdminMetadata } from "../clerk";
import { log } from "../logger";
import { ErrValidation, ErrAlreadyAdmin, ErrProvisioningNotAllowed } from "../errors";

export interface ProvisionAdminInput {
  clerkUserId: string;
  email?: string;
}

function canProvisionAdmin(principal: Principal): boolean {
  const allowlist = process.env.PROVISIONING_ADMIN_ALLOWLIST;
  if (!allowlist) return true;
  const allowed = allowlist.split(",").map((s) => s.trim()).filter(Boolean);
  return allowed.includes(principal.clerkUserId);
}

export const provisioningService = {
  async provisionAdmin(principal: Principal, input: ProvisionAdminInput): Promise<UserRow> {
    if (!input.clerkUserId || input.clerkUserId.trim().length === 0) {
      throw ErrValidation;
    }
    if (!canProvisionAdmin(principal)) {
      throw ErrProvisioningNotAllowed;
    }

    const user = await withTransaction(async (tx) => {
      const upserted = await usersRepository.upsertFromWebhook(tx, input.clerkUserId, input.email ?? null);
      const existingRoles = await userRolesRepository.findByUserId(upserted.id);
      if (existingRoles.includes("admin")) {
        throw ErrAlreadyAdmin;
      }
      await userRolesRepository.insert(tx, upserted.id, "admin");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "provision_admin", "user", upserted.id, {
        email: input.email ?? null,
      });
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