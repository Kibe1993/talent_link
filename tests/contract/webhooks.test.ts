import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  webhooksService: vi.fn(),
  svixVerify: vi.fn(),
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
}));

vi.mock("@/lib/server/services/webhooks.service", () => ({
  webhooksService: {
    applyClerkEvent: mocks.webhooksService,
  },
}));

vi.mock("@/lib/server/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, retryAfter: 0 }),
  WEBHOOK_RATE_LIMIT: 60,
}));

vi.mock("svix", () => ({
  Webhook: class MockWebhook {
    verify = mocks.svixVerify;
  },
}));

import { POST as webhookPOST } from "@/app/api/v1/webhooks/clerk/route";
import { ErrDuplicateEvent } from "@/lib/server/errors";

const ORIG_SECRET = process.env.CLERK_WEBHOOK_SECRET;

describe("POST /v1/webhooks/clerk — contract", () => {
  beforeEach(() => {
    process.env.CLERK_WEBHOOK_SECRET = "whsec_test_secret_1234567890";
    mocks.webhooksService.mockResolvedValue(undefined);
    mocks.svixVerify.mockReturnValue({ type: "user.created", data: { id: "user_1", email_addresses: [{ email_address: "u@x.com" }] } });
  });

  afterEach(() => {
    if (ORIG_SECRET === undefined) delete process.env.CLERK_WEBHOOK_SECRET;
    else process.env.CLERK_WEBHOOK_SECRET = ORIG_SECRET;
    vi.clearAllMocks();
  });

  it("returns 503 when CLERK_WEBHOOK_SECRET not configured", async () => {
    delete process.env.CLERK_WEBHOOK_SECRET;

    const res = await webhookPOST(new Request("http://localhost:3000/v1/webhooks/clerk", {
      method: "POST",
      body: "{}",
    }));
    expect(res.status).toBe(503);
  });

  it("returns 401 when svix headers missing", async () => {
    const res = await webhookPOST(new Request("http://localhost:3000/v1/webhooks/clerk", {
      method: "POST",
      body: "{}",
      headers: { "Content-Type": "application/json" },
    }));
    expect(res.status).toBe(401);
  });

  it("returns 204 on duplicate event (idempotent)", async () => {
    mocks.webhooksService.mockRejectedValue(ErrDuplicateEvent);

    const res = await webhookPOST(new Request("http://localhost:3000/v1/webhooks/clerk", {
      method: "POST",
      body: JSON.stringify({ type: "user.created", data: { id: "user_1" } }),
      headers: {
        "svix-id": "evt_123",
        "svix-signature": "fake_sig",
        "svix-timestamp": String(Math.floor(Date.now() / 1000)),
      },
    }));
    expect(res.status).toBe(204);
  });
});