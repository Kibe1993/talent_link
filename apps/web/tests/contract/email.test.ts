import { vi, describe, it, expect, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  providerSend: vi.fn(),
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

vi.mock("@/lib/server/email/provider", () => ({
  emailProvider: { send: mocks.providerSend },
}));

import { emailService } from "@/lib/server/email/service";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import { verificationApprovedTemplate } from "@/lib/server/email/templates/verification-approved";
import { verificationRejectedTemplate } from "@/lib/server/email/templates/verification-rejected";
import { applicationReceivedTemplate } from "@/lib/server/email/templates/application-received";
import { messageReceivedTemplate } from "@/lib/server/email/templates/message-received";

const USER_ID = "00000000-0000-0000-0000-000000000001";
const USER_EMAIL = "test@example.com";

function seedUser(pool: FakePool, email: string | null = USER_EMAIL): void {
  pool.when("FROM users WHERE id = $1", () => [
    { id: USER_ID, clerk_user_id: "clerk_1", email, status: "active", created_at: new Date(), updated_at: new Date() },
  ]);
}

describe("email templates", () => {
  it("verificationApproved produces {subject, html, text}", () => {
    const t = verificationApprovedTemplate({ candidateName: "Jane" });
    expect(t.subject).toContain("verified");
    expect(t.html).toContain("Jane");
    expect(t.html).toContain("<html>");
    expect(t.text).toContain("Jane");
    expect(t.text).toContain("Verified");
  });

  it("verificationRejected includes reason when provided", () => {
    const t = verificationRejectedTemplate({ candidateName: "Jane", reason: "Invalid ID" });
    expect(t.subject).toContain("attention");
    expect(t.html).toContain("Invalid ID");
    expect(t.text).toContain("Invalid ID");
  });

  it("verificationRejected works without reason", () => {
    const t = verificationRejectedTemplate({ candidateName: "Jane" });
    expect(t.html).toContain("Jane");
    expect(t.text).toContain("Jane");
  });

  it("applicationReceived includes job title and candidate name", () => {
    const t = applicationReceivedTemplate({
      employerName: "Acme",
      jobTitle: "Senior Plumber",
      candidateName: "John",
    });
    expect(t.subject).toContain("Senior Plumber");
    expect(t.html).toContain("John");
    expect(t.html).toContain("Senior Plumber");
    expect(t.text).toContain("Acme");
  });

  it("messageReceived includes employer name and subject", () => {
    const t = messageReceivedTemplate({
      candidateName: "Jane",
      employerName: "Acme",
      subject: "Interview invitation",
    });
    expect(t.subject).toContain("Acme");
    expect(t.subject).toContain("Interview invitation");
    expect(t.html).toContain("Interview invitation");
    expect(t.text).toContain("Interview invitation");
  });

  it("all templates escape HTML in names", () => {
    const t = verificationApprovedTemplate({ candidateName: "<script>alert(1)</script>" });
    expect(t.html).not.toContain("<script>alert(1)</script>");
    expect(t.html).toContain("&lt;script&gt;");
  });
});

describe("emailService.sendEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends a template to an email address via provider", async () => {
    mocks.providerSend.mockResolvedValue({ ok: true, id: "msg-1" });

    const template = verificationApprovedTemplate({ candidateName: "Jane" });
    const result = await emailService.sendEmail(template, USER_EMAIL);

    expect(result.ok).toBe(true);
    expect(result.id).toBe("msg-1");
    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER_EMAIL, subject: template.subject }),
    );
  });

  it("returns not ok for empty recipient", async () => {
    const template = verificationApprovedTemplate({ candidateName: "Jane" });
    const result = await emailService.sendEmail(template, "");
    expect(result.ok).toBe(false);
    expect(mocks.providerSend).not.toHaveBeenCalled();
  });

  it("returns not ok when provider fails", async () => {
    mocks.providerSend.mockResolvedValue({ ok: false, error: "SMTP down" });

    const template = verificationApprovedTemplate({ candidateName: "Jane" });
    const result = await emailService.sendEmail(template, USER_EMAIL);

    expect(result.ok).toBe(false);
    expect(result.error).toBe("SMTP down");
  });

  it("never throws when provider throws", async () => {
    mocks.providerSend.mockRejectedValue(new Error("Network error"));

    const template = verificationApprovedTemplate({ candidateName: "Jane" });
    const result = await emailService.sendEmail(template, USER_EMAIL);

    expect(result.ok).toBe(false);
  });
});

describe("emailService.sendForNotification", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    vi.clearAllMocks();
    mocks.getPool.mockResolvedValue(pool);
    mocks.providerSend.mockResolvedValue({ ok: true, id: "msg-1" });
  });

  it("resolves user email and sends template", async () => {
    seedUser(pool);
    await emailService.sendForNotification("verification_approved", USER_ID, { candidateName: "Jane" });
    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER_EMAIL }),
    );
  });

  it("skips when user not found", async () => {
    pool.when("FROM users WHERE id = $1", () => []);
    await emailService.sendForNotification("verification_approved", USER_ID, {});
    expect(mocks.providerSend).not.toHaveBeenCalled();
  });

  it("skips when user has no email", async () => {
    seedUser(pool, null);
    await emailService.sendForNotification("verification_approved", USER_ID, {});
    expect(mocks.providerSend).not.toHaveBeenCalled();
  });

  it("never throws on error", async () => {
    pool.when("FROM users WHERE id = $1", () => {
      throw new Error("DB down");
    });
    await expect(
      emailService.sendForNotification("verification_approved", USER_ID, {}),
    ).resolves.toBeUndefined();
  });

  it("maps application_submitted to application-received template", async () => {
    seedUser(pool);
    await emailService.sendForNotification("application_submitted", USER_ID, {
      employerName: "Acme",
      jobTitle: "Plumber",
      candidateName: "John",
    });
    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ subject: expect.stringContaining("Plumber") }),
    );
  });

  it("maps message_received to message-received template", async () => {
    seedUser(pool);
    await emailService.sendForNotification("message_received", USER_ID, {
      candidateName: "Jane",
      employerName: "Acme",
      subject: "Hello",
    });
    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ subject: expect.stringContaining("Acme") }),
    );
  });

  it("maps verification_rejected with reason", async () => {
    seedUser(pool);
    await emailService.sendForNotification("verification_rejected", USER_ID, {
      candidateName: "Jane",
      reason: "Invalid documents",
    });
    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER_EMAIL }),
    );
  });
});

describe("notificationsService.notify — email wiring", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }),
    );
    vi.clearAllMocks();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }),
    );
    mocks.providerSend.mockResolvedValue({ ok: true, id: "msg-1" });
  });

  it("sends email when emailContext is provided", async () => {
    pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
    pool.when("INSERT INTO notifications", () => [{
      id: "n1", recipient_id: USER_ID, type: "verification_approved",
      title: "Verified", body: "ok", read: false, entity_type: null, entity_id: null,
      created_at: new Date(),
    }]);
    seedUser(pool);

    await notificationsService.notify({
      recipientId: USER_ID,
      type: "verification_approved",
      title: "Verified",
      body: "ok",
      emailContext: { candidateName: "Jane" },
    });

    expect(mocks.providerSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER_EMAIL }),
    );
  });

  it("does not send email when emailContext is omitted", async () => {
    pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
    pool.when("INSERT INTO notifications", () => [{
      id: "n1", recipient_id: USER_ID, type: "application_submitted",
      title: "New app", body: "ok", read: false, entity_type: null, entity_id: null,
      created_at: new Date(),
    }]);

    await notificationsService.notify({
      recipientId: USER_ID,
      type: "application_submitted",
      title: "New app",
      body: "ok",
    });

    expect(mocks.providerSend).not.toHaveBeenCalled();
  });

  it("email failure does not break notification creation", async () => {
    pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(0) }]);
    pool.when("INSERT INTO notifications", () => [{
      id: "n1", recipient_id: USER_ID, type: "verification_approved",
      title: "Verified", body: "ok", read: false, entity_type: null, entity_id: null,
      created_at: new Date(),
    }]);
    seedUser(pool);
    mocks.providerSend.mockRejectedValue(new Error("SMTP down"));

    await expect(
      notificationsService.notify({
        recipientId: USER_ID,
        type: "verification_approved",
        title: "Verified",
        body: "ok",
        emailContext: { candidateName: "Jane" },
      }),
    ).resolves.toBeUndefined();
  });

  it("dedup skips both notification and email", async () => {
    pool.when("count(*)::bigint FROM notifications", () => [{ count: BigInt(1) }]);
    seedUser(pool);

    await notificationsService.notify({
      recipientId: USER_ID,
      type: "verification_approved",
      title: "Verified",
      body: "ok",
      emailContext: { candidateName: "Jane" },
    });

    const insertCalls = pool.callsFor("INSERT INTO notifications");
    expect(insertCalls).toHaveLength(0);
    expect(mocks.providerSend).not.toHaveBeenCalled();
  });
});