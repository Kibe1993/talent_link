import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockRateLimit, mockHeaders, mockLogin, mockRegister, mockAddMessage, mockAddTestimony, mockGetViewer } = vi.hoisted(() => ({
  mockRateLimit: vi.fn(),
  mockHeaders: vi.fn(),
  mockLogin: vi.fn(),
  mockRegister: vi.fn(),
  mockAddMessage: vi.fn(),
  mockAddTestimony: vi.fn(),
  mockGetViewer: vi.fn(),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  rateLimit: mockRateLimit,
  AUTH_RATE_LIMIT: 30,
  WEBHOOK_RATE_LIMIT: 60,
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

vi.mock("@/lib/marketplace/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/marketplace/store")>();
  return {
    ...actual,
    marketplace: {
      ...actual.marketplace,
      login: mockLogin,
      register: mockRegister,
      addMessage: mockAddMessage,
      addTestimony: mockAddTestimony,
    },
  };
});

vi.mock("@/lib/marketplace/queries", () => ({
  getViewer: mockGetViewer,
  getOptionalViewer: mockGetViewer,
}));

function setIp(ip: string) {
  mockHeaders.mockResolvedValue({
    get: (key: string) => (key === "x-forwarded-for" ? ip : null),
  });
}

function allowRateLimit() {
  mockRateLimit.mockResolvedValue({ allowed: true, retryAfter: 0 });
}

function blockRateLimit(retryAfter = 60) {
  mockRateLimit.mockResolvedValue({ allowed: false, retryAfter });
}

function formData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    fd.set(key, value);
  }
  return fd;
}

beforeEach(() => {
  mockRateLimit.mockReset();
  mockHeaders.mockReset();
  mockLogin.mockReset();
  mockRegister.mockReset();
  mockAddMessage.mockReset();
  mockAddTestimony.mockReset();
  mockGetViewer.mockReset();
  setIp("1.2.3.4");
  allowRateLimit();
});

afterEach(() => {
  vi.resetModules();
});

describe("rate limit on server actions", () => {
  describe("signIn", () => {
    it("calls rateLimit with limit 10 and key including IP + email", async () => {
      const { signIn } = await import("@/lib/marketplace/actions");
      mockLogin.mockResolvedValue(null);
      await signIn({ error: "" }, formData({ account: "employer", email: "a@b.co.ke", password: "wrongpass" }));
      expect(mockRateLimit).toHaveBeenCalledWith("signIn:1.2.3.4:a@b.co.ke", 10);
    });

    it("returns rate limit error when limit exceeded", async () => {
      const { signIn } = await import("@/lib/marketplace/actions");
      blockRateLimit(30);
      const result = await signIn({ error: "" }, formData({ account: "employer", email: "a@b.co.ke", password: "x" }));
      expect(result.error).toBe("Too many attempts. Please wait a moment and try again.");
    });

    it("returns identical error for non-existent email and wrong password", async () => {
      const { signIn } = await import("@/lib/marketplace/actions");
      mockLogin.mockResolvedValue(null);
      const r1 = await signIn({ error: "" }, formData({ account: "employer", email: "nobody@b.co.ke", password: "x" }));
      const r2 = await signIn({ error: "" }, formData({ account: "employer", email: "a@b.co.ke", password: "wrongpass" }));
      expect(r1.error).toBe(r2.error);
    });
  });

  describe("register", () => {
    it("calls rateLimit with limit 30 and key including IP + email", async () => {
      const { register } = await import("@/lib/marketplace/actions");
      mockRegister.mockResolvedValue({ ok: false });
      await register({ error: "" }, formData({ role: "employer", name: "Jane", email: "j@b.co.ke", password: "longpass1" }));
      expect(mockRateLimit).toHaveBeenCalledWith("register:1.2.3.4:j@b.co.ke", 30);
    });

    it("returns rate limit error when limit exceeded", async () => {
      const { register } = await import("@/lib/marketplace/actions");
      blockRateLimit();
      const result = await register({ error: "" }, formData({ role: "employer", name: "Jane", email: "j@b.co.ke", password: "longpass1" }));
      expect(result.error).toBe("Too many attempts. Please wait a moment and try again.");
    });
  });

  describe("beginPayment", () => {
    it("calls rateLimit with limit 10 (stricter)", async () => {
      const { beginPayment } = await import("@/lib/marketplace/actions");
      mockGetViewer.mockResolvedValue(null);
      try {
        await beginPayment(formData({ plan: "monthly", provider: "sandbox" }));
      } catch {
        // redirect throws — expected
      }
      expect(mockRateLimit).toHaveBeenCalledWith("beginPayment:1.2.3.4", 10);
    });
  });

  describe("sendContact", () => {
    it("calls rateLimit with limit 30", async () => {
      const { sendContact } = await import("@/lib/marketplace/actions");
      mockAddMessage.mockResolvedValue(undefined);
      try {
        await sendContact({ error: "" }, formData({ name: "Jane", email: "j@b.co.ke", message: "This is a test message." }));
      } catch {
        // redirect throws — expected
      }
      expect(mockRateLimit).toHaveBeenCalledWith("sendContact:1.2.3.4", 30);
    });
  });

  describe("sendTestimony", () => {
    it("calls rateLimit with limit 30", async () => {
      const { sendTestimony } = await import("@/lib/marketplace/actions");
      mockGetViewer.mockResolvedValue(null);
      await sendTestimony({ error: "" }, formData({ quote: "A".repeat(30), roleLine: "Dev", rating: "5" }));
      expect(mockRateLimit).toHaveBeenCalledWith("sendTestimony:1.2.3.4", 30);
    });
  });

  describe("sendMessage", () => {
    it("calls rateLimit with limit 30 and returns rate_limited when exceeded", async () => {
      const { sendMessage } = await import("@/lib/marketplace/actions");
      blockRateLimit();
      const result = await sendMessage("cand-1", "Hello", "Body text");
      expect(mockRateLimit).toHaveBeenCalledWith("sendMessage:1.2.3.4", 30);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("rate_limited");
      }
    });
  });

  describe("per-IP isolation", () => {
    it("different IPs produce different rate limit keys", async () => {
      const { signIn } = await import("@/lib/marketplace/actions");
      mockLogin.mockResolvedValue(null);

      setIp("1.1.1.1");
      await signIn({ error: "" }, formData({ account: "employer", email: "a@b.co.ke", password: "x" }));
      expect(mockRateLimit).toHaveBeenLastCalledWith("signIn:1.1.1.1:a@b.co.ke", 10);

      setIp("2.2.2.2");
      await signIn({ error: "" }, formData({ account: "employer", email: "a@b.co.ke", password: "x" }));
      expect(mockRateLimit).toHaveBeenLastCalledWith("signIn:2.2.2.2:a@b.co.ke", 10);
    });
  });

  describe("limit strictness", () => {
    it("beginPayment (10) is stricter than sendContact (30)", async () => {
      const { beginPayment, sendContact } = await import("@/lib/marketplace/actions");
      mockGetViewer.mockResolvedValue(null);
      mockAddMessage.mockResolvedValue(undefined);

      try {
        await beginPayment(formData({ plan: "monthly", provider: "sandbox" }));
      } catch {
        // redirect
      }
      const beginLimit = mockRateLimit.mock.calls[0]?.[1] as number;

      try {
        await sendContact({ error: "" }, formData({ name: "Jane", email: "j@b.co.ke", message: "This is a test message." }));
      } catch {
        // redirect
      }
      const contactLimit = mockRateLimit.mock.calls[1]?.[1] as number;

      expect(beginLimit).toBeLessThan(contactLimit);
    });
  });
});