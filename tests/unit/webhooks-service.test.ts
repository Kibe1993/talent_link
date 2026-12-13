import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  markProcessed: vi.fn(),
  findByClerkId: vi.fn(),
  upsertFromWebhook: vi.fn(),
  markDeleted: vi.fn(),
  findByUserId: vi.fn(),
  insert: vi.fn(),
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
    upsertFromWebhook: mocks.upsertFromWebhook,
    markDeleted: mocks.markDeleted,
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: { findByUserId: mocks.findByUserId, insert: mocks.insert },
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/server/errors", () => ({
  DomainError: class DomainError extends Error {
    constructor(public code: string, public httpStatus: number, public title: string, message: string) { super(message); }
  },
  ErrDuplicateEvent: { code: "duplicate_event", httpStatus: 204 },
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
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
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