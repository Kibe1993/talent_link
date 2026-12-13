import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  markProcessed: vi.fn(),
  findByClerkId: vi.fn(),
  upsertFromWebhook: vi.fn(),
  markDeleted: vi.fn(),
  findByUserId: vi.fn(),
  insert: vi.fn(),
  logWarn: vi.fn(),
  ErrEmailConflict: { code: "email_conflict", httpStatus: 409 },
  ErrDatabaseUnavailable: { code: "database_unavailable", httpStatus: 503 },
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/webhook-events.repository", () => ({
  webhookEventsRepository: { markProcessed: mocks.markProcessed },
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    findByClerkId: mocks.findByClerkId,
    findByEmail: vi.fn().mockResolvedValue(null),
    upsertFromWebhook: mocks.upsertFromWebhook,
    markDeleted: mocks.markDeleted,
    clearEmail: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: { findByUserId: mocks.findByUserId, insert: mocks.insert },
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: mocks.logWarn, error: vi.fn() },
}));

vi.mock("@/lib/server/errors", () => ({
  DomainError: class DomainError extends Error {
    constructor(public code: string, public httpStatus: number, public title: string, message: string) { super(message); }
  },
  ErrDuplicateEvent: { code: "duplicate_event", httpStatus: 204 },
  ErrEmailConflict: mocks.ErrEmailConflict,
  ErrDatabaseUnavailable: mocks.ErrDatabaseUnavailable,
}));

vi.mock("@/lib/server/clerk", () => ({
  syncRoleMetadataBestEffort: vi.fn(),
}));

import { webhooksService, type ClerkEvent } from "@/lib/server/services/webhooks.service";

function makeEvent(
  eventType: string,
  clerkUserId = "user_1",
  email = "u@x.com",
  publicRole: unknown = undefined,
  unsafeRole: unknown = undefined,
): ClerkEvent {
  return { svixId: "evt_1", eventType, clerkUserId, email, publicRole, unsafeRole };
}

describe("Bug 1: user.deleted event handling", () => {
  beforeEach(() => {
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({ query: vi.fn().mockResolvedValue(undefined) }));
    mocks.markProcessed.mockResolvedValue(true);
    mocks.findByClerkId.mockResolvedValue(null);
    mocks.upsertFromWebhook.mockResolvedValue({ id: "u1", status: "active" });
    mocks.markDeleted.mockResolvedValue(undefined);
    mocks.findByUserId.mockResolvedValue([]);
    mocks.insert.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls markDeleted on user.deleted event and does NOT upsert", async () => {
    await webhooksService.applyClerkEvent(makeEvent("user.deleted"));

    expect(mocks.markDeleted).toHaveBeenCalledWith("user_1");
    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
  });

  it("calls markDeleted even if user is already deleted (idempotent)", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "u1", status: "deleted" });

    await webhooksService.applyClerkEvent(makeEvent("user.deleted"));

    expect(mocks.markDeleted).toHaveBeenCalledWith("user_1");
    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
  });

  it("does NOT upsert when user.created event arrives for a deleted user", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "u1", status: "deleted" });

    await webhooksService.applyClerkEvent(makeEvent("user.created"));

    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
  });

  it("upserts normally for user.created when user is not deleted", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "u1", status: "active" });

    await webhooksService.applyClerkEvent(makeEvent("user.created"));

    expect(mocks.upsertFromWebhook).toHaveBeenCalled();
  });
});

describe("Bug: email conflict on webhook upsert", () => {
  beforeEach(() => {
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({ query: vi.fn().mockResolvedValue(undefined) }));
    mocks.markProcessed.mockResolvedValue(true);
    mocks.findByClerkId.mockResolvedValue(null);
    mocks.findByUserId.mockResolvedValue([]);
    mocks.insert.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it("swallows ErrEmailConflict and does not throw", async () => {
    mocks.upsertFromWebhook.mockRejectedValueOnce(mocks.ErrEmailConflict);

    await expect(webhooksService.applyClerkEvent(makeEvent("user.updated", "user_1", "new@x.com"))).resolves.toBeUndefined();
  });

  it("logs warning with upsert.email_conflict and clerkUserId on ErrEmailConflict", async () => {
    mocks.upsertFromWebhook.mockRejectedValueOnce(mocks.ErrEmailConflict);

    await webhooksService.applyClerkEvent(makeEvent("user.updated", "user_1", "new@x.com"));

    expect(mocks.logWarn).toHaveBeenCalledWith(
      "upsert.email_conflict",
      expect.objectContaining({ clerkUserId: "user_1" }),
    );
  });

  it("re-throws non-email-conflict errors (e.g. ErrDatabaseUnavailable)", async () => {
    mocks.upsertFromWebhook.mockRejectedValueOnce(mocks.ErrDatabaseUnavailable);

    await expect(webhooksService.applyClerkEvent(makeEvent("user.updated", "user_1", "new@x.com"))).rejects.toBe(mocks.ErrDatabaseUnavailable);
  });
});