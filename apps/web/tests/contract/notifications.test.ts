import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: mocks.currentUser,
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

import { notificationsRepository } from "@/lib/server/repositories/notifications.repository";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";

const USER_ID = "00000000-0000-0000-0000-000000000001";
const NOTIFICATION_ID = "00000000-0000-1000-8000-0000000000n1";

function makeNotification(overrides: Partial<{
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  entity_type: string | null;
  entity_id: string | null;
  created_at: Date;
}> = {}) {
  return {
    id: NOTIFICATION_ID,
    recipient_id: USER_ID,
    type: "application_submitted",
    title: "New application",
    body: "A candidate applied",
    read: false,
    entity_type: "application",
    entity_id: "app-1",
    created_at: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

describe("notificationsRepository — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => {
        return cb({ query: pool.query });
      },
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("create", () => {
    it("inserts and returns the notification row", async () => {
      const row = makeNotification();
      pool.when("INSERT INTO notifications", () => [row]);

      const result = await notificationsRepository.create(null, {
        recipientId: USER_ID,
        type: "application_submitted",
        title: "New application",
        body: "A candidate applied",
        entityType: "application",
        entityId: "app-1",
      });

      expect(result).toEqual(row);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO notifications"),
        expect.arrayContaining([USER_ID, "application_submitted", "New application", "A candidate applied"]),
      );
    });

    it("passes null for optional entity fields when omitted", async () => {
      const row = makeNotification({ entity_type: null, entity_id: null });
      pool.when("INSERT INTO notifications", () => [row]);

      await notificationsRepository.create(null, {
        recipientId: USER_ID,
        type: "message_received",
        title: "Hello",
        body: "World",
      });

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([USER_ID, "message_received", "Hello", "World", null, null]),
      );
    });
  });

  describe("listForUser", () => {
    it("returns notifications ordered by created_at desc", async () => {
      const rows = [makeNotification({ id: "n1" }), makeNotification({ id: "n2" })];
      pool.when("FROM notifications WHERE recipient_id", () => rows);

      const result = await notificationsRepository.listForUser(USER_ID, 20, 0);

      expect(result).toEqual(rows);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at DESC"),
        [USER_ID, 20, 0],
      );
    });

    it("returns empty array when no notifications", async () => {
      pool.when("FROM notifications WHERE recipient_id", () => []);
      const result = await notificationsRepository.listForUser(USER_ID, 20, 0);
      expect(result).toEqual([]);
    });
  });

  describe("markRead", () => {
    it("updates and returns the row", async () => {
      const row = makeNotification({ read: true });
      pool.when("UPDATE notifications SET read", () => [row]);

      const result = await notificationsRepository.markRead(NOTIFICATION_ID, USER_ID);

      expect(result).toEqual(row);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("SET read = true"),
        [NOTIFICATION_ID, USER_ID],
      );
    });

    it("returns null when notification not found or not owned", async () => {
      pool.when("UPDATE notifications SET read", () => []);
      const result = await notificationsRepository.markRead(NOTIFICATION_ID, USER_ID);
      expect(result).toBeNull();
    });
  });

  describe("countUnread", () => {
    it("returns the count as a number", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(3) }]);

      const result = await notificationsRepository.countUnread(USER_ID);

      expect(result).toBe(3);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("read = false"),
        [USER_ID],
      );
    });

    it("returns 0 when no unread notifications", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
      const result = await notificationsRepository.countUnread(USER_ID);
      expect(result).toBe(0);
    });
  });

  describe("existsByEvent", () => {
    it("returns true when a matching notification exists within 24h", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(1) }]);

      const result = await notificationsRepository.existsByEvent(USER_ID, "application_submitted", "app-1");

      expect(result).toBe(true);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("interval '24 hours'"),
        [USER_ID, "application_submitted", "app-1"],
      );
    });

    it("returns false when no matching notification", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);

      const result = await notificationsRepository.existsByEvent(USER_ID, "application_submitted", "app-1");

      expect(result).toBe(false);
    });

    it("passes null entityId when not provided", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);

      await notificationsRepository.existsByEvent(USER_ID, "message_received", null);

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        [USER_ID, "message_received", null],
      );
    });
  });
});

describe("notificationsService — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => {
        return cb({ query: pool.query });
      },
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("notify", () => {
    it("creates a notification when no duplicate exists", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
      const row = makeNotification();
      pool.when("INSERT INTO notifications", () => [row]);

      await notificationsService.notify({
        recipientId: USER_ID,
        type: "application_submitted",
        title: "New application",
        body: "A candidate applied",
        entityType: "application",
        entityId: "app-1",
      });

      const insertCalls = pool.callsFor("INSERT INTO notifications");
      expect(insertCalls).toHaveLength(1);
    });

    it("skips creation when a duplicate exists within 24h", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(1) }]);
      pool.when("INSERT INTO notifications", () => [makeNotification()]);

      await notificationsService.notify({
        recipientId: USER_ID,
        type: "application_submitted",
        title: "New application",
        body: "A candidate applied",
        entityType: "application",
        entityId: "app-1",
      });

      const insertCalls = pool.callsFor("INSERT INTO notifications");
      expect(insertCalls).toHaveLength(0);
    });

    it("never throws on repository error", async () => {
      pool.when("count(*)::bigint FROM notifications", () => {
        throw new Error("DB connection lost");
      });

      await expect(
        notificationsService.notify({
          recipientId: USER_ID,
          type: "message_received",
          title: "Hello",
          body: "World",
        }),
      ).resolves.toBeUndefined();
    });

    it("never throws on insert error", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
      pool.when("INSERT INTO notifications", () => {
        throw new Error("Insert failed");
      });

      await expect(
        notificationsService.notify({
          recipientId: USER_ID,
          type: "message_received",
          title: "Hello",
          body: "World",
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe("listForUser", () => {
    it("delegates to repository with default limit and offset", async () => {
      const rows = [makeNotification()];
      pool.when("FROM notifications WHERE recipient_id", () => rows);

      const result = await notificationsService.listForUser(USER_ID);

      expect(result).toEqual(rows);
      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        [USER_ID, 20, 0],
      );
    });

    it("passes custom limit and offset", async () => {
      pool.when("FROM notifications WHERE recipient_id", () => []);
      await notificationsService.listForUser(USER_ID, 10, 5);
      expect(pool.query).toHaveBeenCalledWith(expect.any(String), [USER_ID, 10, 5]);
    });
  });

  describe("markRead", () => {
    it("delegates to repository", async () => {
      pool.when("UPDATE notifications SET read", () => [makeNotification({ read: true })]);
      await notificationsService.markRead(NOTIFICATION_ID, USER_ID);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("SET read = true"),
        [NOTIFICATION_ID, USER_ID],
      );
    });
  });

  describe("countUnread", () => {
    it("delegates to repository", async () => {
      pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(5) }]);
      const result = await notificationsService.countUnread(USER_ID);
      expect(result).toBe(5);
    });
  });
});