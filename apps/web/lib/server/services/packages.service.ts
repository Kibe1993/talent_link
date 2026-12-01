import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { packagesRepository, type PackageRow } from "../repositories/packages.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { ErrPackageHasActiveEntitlements, ErrNotFound } from "../errors";

export interface PackageCreateInput {
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  accessDurationDays: number;
  contactUnlockLimit: number;
  permittedFeatures: string[];
  packageType: string;
}

export interface PackageUpdateInput {
  name: string;
  description: string;
  priceCents: number;
  accessDurationDays: number;
  contactUnlockLimit: number;
  permittedFeatures: string[];
  active: boolean;
}

export const packagesService = {
  async listActive(): Promise<PackageRow[]> {
    return packagesRepository.listActive();
  },

  async listAll(): Promise<PackageRow[]> {
    return packagesRepository.listAll();
  },

  async create(principal: Principal, input: PackageCreateInput): Promise<PackageRow> {
    return withTransaction(async (tx) => {
      const pkg = await packagesRepository.create(tx, input);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "package.create", "package", pkg.id, {
        name: pkg.name,
        packageType: pkg.package_type,
      });
      return pkg;
    });
  },

  async update(principal: Principal, id: string, input: PackageUpdateInput): Promise<PackageRow> {
    const activeCount = await packagesRepository.countActiveEntitlements(id);
    if (activeCount > 0) {
      throw ErrPackageHasActiveEntitlements;
    }

    return withTransaction(async (tx) => {
      const pkg = await packagesRepository.update(tx, id, input);
      if (!pkg) {
        throw ErrNotFound;
      }
      await auditLogRepository.insertWithinTx(tx, principal.userId, "package.update", "package", id, {
        name: pkg.name,
        active: pkg.active,
      });
      return pkg;
    });
  },

  async delete(principal: Principal, id: string): Promise<void> {
    const activeCount = await packagesRepository.countActiveEntitlements(id);
    if (activeCount > 0) {
      throw ErrPackageHasActiveEntitlements;
    }

    await withTransaction(async (tx) => {
      await packagesRepository.softDelete(tx, id);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "package.delete", "package", id, {});
    });
  },
};