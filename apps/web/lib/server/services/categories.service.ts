import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { categoriesRepository, type CategoryRow } from "../repositories/categories.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { ErrNotFound } from "../errors";

export interface CategoryCreateInput {
  name: string;
  type: string;
}

export interface CategoryUpdateInput {
  name: string;
  type: string;
  active: boolean;
}

export const categoriesService = {
  async list(): Promise<CategoryRow[]> {
    return categoriesRepository.list();
  },

  async create(principal: Principal, input: CategoryCreateInput): Promise<CategoryRow> {
    return withTransaction(async (tx) => {
      const category = await categoriesRepository.create(tx, input.name, input.type);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "category.create", "category", category.id, {
        name: category.name,
        type: category.type,
      });
      return category;
    });
  },

  async update(principal: Principal, id: string, input: CategoryUpdateInput): Promise<CategoryRow> {
    return withTransaction(async (tx) => {
      const category = await categoriesRepository.update(tx, id, input.name, input.type, input.active);
      if (!category) {
        throw ErrNotFound;
      }
      await auditLogRepository.insertWithinTx(tx, principal.userId, "category.update", "category", id, {
        name: category.name,
        type: category.type,
        active: category.active,
      });
      return category;
    });
  },

  async delete(principal: Principal, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      await categoriesRepository.softDelete(tx, id);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "category.delete", "category", id, {});
    });
  },
};