import { ErrValidation } from "../errors";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

export interface PaginationParams {
  limit: number;
  offset: number;
}

export function parsePagination(rawLimit: unknown, rawPage: unknown): PaginationParams {
  let limit = DEFAULT_PAGE_SIZE;
  let page = 1;

  if (rawLimit !== undefined && rawLimit !== null && rawLimit !== "") {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw ErrValidation;
    }
    limit = Math.min(parsed, MAX_PAGE_SIZE);
  }

  if (rawPage !== undefined && rawPage !== null && rawPage !== "") {
    const parsed = Number(rawPage);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw ErrValidation;
    }
    page = parsed;
  }

  return { limit, offset: (page - 1) * limit };
}

export function defaultPagination(): PaginationParams {
  return { limit: DEFAULT_PAGE_SIZE, offset: 0 };
}