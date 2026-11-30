import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import type { Viewer } from "@/lib/marketplace/types";

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) =>
      createElement("a", { href, className }, children),
  };
});

vi.mock("@/lib/marketplace/actions", () => ({
  resolveAccount: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("./SiteHeader.module.css", () => ({ default: {} }));

function mkViewer(overrides: Partial<Viewer>): Viewer {
  return {
    id: "user_1",
    email: "person@example.com",
    name: "Person",
    role: "candidate",
    memberships: ["candidate"],
    accountReview: false,
    subscribed: false,
    plan: null,
    subscriptionExpiresAt: null,
    isAdmin: false,
    ...overrides,
  };
}

describe("AccountMenu dashboard routing", () => {
  it("links to /admin when isAdmin is true", async () => {
    const { AccountMenu } = await import("./AccountMenu");
    const viewer = mkViewer({ isAdmin: true });
    const markup = await renderToStaticMarkup(
      AccountMenu({ viewer, clerk: false }),
    );
    expect(markup).toContain('href="/admin"');
  });

  it("links to /candidate/dashboard when isAdmin is false and role is candidate", async () => {
    const { AccountMenu } = await import("./AccountMenu");
    const viewer = mkViewer({ isAdmin: false, role: "candidate" });
    const markup = await renderToStaticMarkup(
      AccountMenu({ viewer, clerk: false }),
    );
    expect(markup).toContain('href="/candidate/dashboard"');
    expect(markup).not.toContain('href="/admin"');
  });

  it("links to /employer/dashboard when isAdmin is false and role is employer", async () => {
    const { AccountMenu } = await import("./AccountMenu");
    const viewer = mkViewer({ isAdmin: false, role: "employer", memberships: ["employer"] });
    const markup = await renderToStaticMarkup(
      AccountMenu({ viewer, clerk: false }),
    );
    expect(markup).toContain('href="/employer/dashboard"');
    expect(markup).not.toContain('href="/admin"');
  });

  it("does not link to /admin when isAdmin is false even for employer role", async () => {
    const { AccountMenu } = await import("./AccountMenu");
    const viewer = mkViewer({ isAdmin: false, role: "employer", memberships: ["employer"] });
    const markup = await renderToStaticMarkup(
      AccountMenu({ viewer, clerk: true }),
    );
    expect(markup).not.toContain('href="/admin"');
  });
});