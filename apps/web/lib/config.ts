export const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

export function apiBaseUrl(): string {
  return "";
}

export function marketplaceApiBaseUrl(): string {
  return "";
}
