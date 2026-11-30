export const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
export type MarketplaceSource = "json" | "api";

export function marketplaceSource(): MarketplaceSource {
  const raw = process.env.MARKETPLACE_SOURCE;
  if (raw === "api") {
    return "api";
  }
  return "json";
}

export function marketplaceApiBaseUrl(): string {
  return process.env.MARKETPLACE_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
}
