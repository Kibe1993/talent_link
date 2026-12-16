import { withTransaction } from "../db";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { entitlementsRepository, type EntitlementRow, type ActiveEntitlementRow, type CandidateContactRow } from "../repositories/entitlements.repository";
import {
  ErrNotFound,
  ErrNoActiveEntitlement,
  ErrEntitlementExpired,
  ErrEntitlementExhausted,
} from "../errors";

const UNLIMITED_SENTINEL = -1;

export function computeRemaining(limit: number, used: number): number | null {
  if (limit === UNLIMITED_SENTINEL) return null;
  return Math.max(0, limit - used);
}

export interface UnlockResult {
  contact: CandidateContactRow;
  remaining: number | null;
}

export const entitlementsService = {
  async unlock(userId: string, candidateId: string): Promise<UnlockResult> {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }

    return withTransaction(async (tx) => {
      const entitlement = await entitlementsRepository.getActiveForUpdate(tx, employerProfile.id);
      if (!entitlement) {
        throw ErrNoActiveEntitlement;
      }

      if (entitlement.expires_at && entitlement.expires_at.getTime() < Date.now()) {
        throw ErrEntitlementExpired;
      }

      if (
        entitlement.unlock_limit !== UNLIMITED_SENTINEL &&
        entitlement.unlocks_used >= entitlement.unlock_limit
      ) {
        throw ErrEntitlementExhausted;
      }

      const alreadyUnlocked = await entitlementsRepository.checkAlreadyUnlocked(
        employerProfile.id,
        candidateId,
        tx,
      );
      if (alreadyUnlocked) {
        const contact = await entitlementsRepository.getCandidateContact(candidateId);
        return {
          contact: contact ?? { phone: "", email: "" },
          remaining: computeRemaining(entitlement.unlock_limit, entitlement.unlocks_used),
        };
      }

      const inserted = await entitlementsRepository.insertUnlockedContact(
        tx,
        employerProfile.id,
        candidateId,
        entitlement.id,
      );

      if (!inserted) {
        const contact = await entitlementsRepository.getCandidateContact(candidateId);
        return {
          contact: contact ?? { phone: "", email: "" },
          remaining: computeRemaining(entitlement.unlock_limit, entitlement.unlocks_used),
        };
      }

      if (entitlement.unlock_limit !== UNLIMITED_SENTINEL) {
        await entitlementsRepository.incrementUnlocksUsed(tx, entitlement.id);
      }

      const contact = await entitlementsRepository.getCandidateContact(candidateId);
      return {
        contact: contact ?? { phone: "", email: "" },
        remaining: computeRemaining(
          entitlement.unlock_limit,
          entitlement.unlock_limit === UNLIMITED_SENTINEL
            ? entitlement.unlocks_used
            : entitlement.unlocks_used + 1,
        ),
      };
    });
  },

  async getActive(userId: string): Promise<ActiveEntitlementRow> {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }
    const entitlement = await entitlementsRepository.getActiveForEmployer(employerProfile.id);
    if (!entitlement) {
      throw ErrNotFound;
    }
    return entitlement;
  },

  async listUnlocked(userId: string) {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }
    return entitlementsRepository.listUnlocked(employerProfile.id);
  },
};