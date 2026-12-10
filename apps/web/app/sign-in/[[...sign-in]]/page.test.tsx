import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

vi.mock("@clerk/nextjs", () => ({
  SignIn: () => null,
}));

vi.mock("@/components/SignInForm", () => ({
  SignInForm: () => null,
}));

vi.mock("@/lib/marketplace/queries", () => ({
  getOptionalViewer: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/marketplace/actions", () => ({
  activateAccount: vi.fn(),
}));

vi.mock("@/lib/marketplace/store", () => ({
  marketplace: { resolveAccount: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children }: { href: string; children: ReactNode }) =>
      createElement("a", { href }, children),
  };
});

vi.mock("@/components/shell.module.css", () => ({ default: {} }));
vi.mock("@/components/SiteHeader.module.css", () => ({ default: {} }));

const origClerkPub = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const origClerkSecret = process.env.CLERK_SECRET_KEY;

afterEach(() => {
  if (origClerkPub === undefined) delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = origClerkPub;
  if (origClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = origClerkSecret;
  vi.resetModules();
});

describe("SignInPage account-selection panel", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.CLERK_SECRET_KEY;
  });

  it("renders candidate and employer links with no admin link", async () => {
    const SignInPage = (await import("./page")).default;
    const markup = await renderToStaticMarkup(
      await SignInPage({
        params: Promise.resolve({ "sign-in": [] }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(markup).toContain('href="/sign-in/candidate"');
    expect(markup).toContain('href="/sign-in/employer"');
    expect(markup).not.toContain('href="/admin"');
    expect(markup.toLowerCase()).not.toContain("admin portal");
  });
});