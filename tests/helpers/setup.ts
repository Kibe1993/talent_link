import { vi } from "vitest";

export interface ServerMocks {
  auth: ReturnType<typeof vi.fn>;
  currentUser: ReturnType<typeof vi.fn>;
  getPool: ReturnType<typeof vi.fn>;
  withTransaction: ReturnType<typeof vi.fn>;
  validateDatabaseUrl: ReturnType<typeof vi.fn>;
  pingDatabase: ReturnType<typeof vi.fn>;
}

export function hoistServerMocks(): ServerMocks {
  return vi.hoisted(() => ({
    auth: vi.fn(),
    currentUser: vi.fn(),
    getPool: vi.fn(),
    withTransaction: vi.fn(),
    validateDatabaseUrl: vi.fn(),
    pingDatabase: vi.fn(),
  }));
}

export function applyServerMocks(mocks: ServerMocks): void {
  vi.mock("@clerk/nextjs/server", () => ({
    auth: mocks.auth,
    currentUser: mocks.currentUser,
  }));
  vi.mock("@/lib/server/db", () => ({
    getPool: mocks.getPool,
    withTransaction: mocks.withTransaction,
    validateDatabaseUrl: mocks.validateDatabaseUrl,
    pingDatabase: mocks.pingDatabase,
    getPoolType: undefined,
  }));
}