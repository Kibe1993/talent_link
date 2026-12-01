export const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
/**
 * MARKETPLACE_SOURCE controls whether the web app reads marketplace data from the
 * local JSON store ("json") or the Go API ("api"). Defaults to "json" for
 * backward compatibility. Set to "api" to route dashboard, analytics, events,
 * entitlements, and messages reads through the Go API.
 *
 * Rollout order: dev (json) → staging (api) → production (per-route).
 * Rollback: set MARKETPLACE_SOURCE=json and redeploy.
 */
export type MarketplaceSource = "json" | "api";

export function marketplaceSource(): MarketplaceSource {
  const raw = process.env.MARKETPLACE_SOURCE;
  if (raw === "api") {
    return "api";
  }
  return "json";
}

export function apiBaseUrl(): string {
  if (process.env.API_URL) {
    return process.env.API_URL;
  }
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
}

export function marketplaceApiBaseUrl(): string {
  return process.env.MARKETPLACE_API_BASE_URL || apiBaseUrl();
}
