import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/**
 * Resolve Clerk frontend-API wildcard origins from the publishable key prefix.
 * Inspects only the prefix (never parses the key body) and always returns both
 * wildcards so the CSP stays robust to dev/live instance swaps. Pure: no env
 * access, no I/O, never throws. (spec §5.5; design §2.1.3.3)
 */
function resolveClerkWildcards(clerkKey: string): readonly string[] {
  if (clerkKey.startsWith("pk_live_")) {
    return ["https://*.clerk.com", "https://*.clerk.accounts.dev"];
  }
  // pk_test_ and any unrecognized/empty value default to the dev-instance host first.
  return ["https://*.clerk.accounts.dev", "https://*.clerk.com"];
}

/**
 * Build the Content-Security-Policy header. Branches on NODE_ENV so production
 * stays strict (no 'unsafe-eval') while development includes the directives
 * React/Clerk dev mode require. (spec §5.1–§5.7; design §2.1.3.2)
 */
export function buildCsp(): string {
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  const nodeEnv = process.env.NODE_ENV ?? "";
  const isProduction = nodeEnv === "production";
  const origins = resolveClerkWildcards(clerkKey);

  // script-src: blob: + cdn.protect.clerk.com permit Clerk workers and the
  // protect/telemetry bootstrap.js; 'unsafe-eval' is dev-only (React dev mode).
  const scriptSrc = [
    "script-src",
    "'self'",
    "'unsafe-inline'",
    "blob:",
    "https://cdn.protect.clerk.com",
    ...origins,
    ...(isProduction ? [] : ["'unsafe-eval'"]),
  ].join(" ");

  // worker-src: explicit directive so Clerk's blob: workers don't fall back to
  // script-src and get blocked.
  const workerSrc = "worker-src 'self' blob:";

  // frame-src: include clerk.accounts.dev so the Clerk sign-in iframe loads.
  const frameSrc = "frame-src 'self' https://*.clerk.com https://*.clerk.accounts.dev";

  // connect-src: include cdn.protect.clerk.com so the bootstrap telemetry connects.
  const connectSrc = [
    "connect-src",
    "'self'",
    "https://*.clerk.com",
    "https://*.clerk.accounts.dev",
    "https://cdn.protect.clerk.com",
    "https://*.supabase.co",
    "https://*.supabase.app",
    "https://res.cloudinary.com",
    "https://api.cloudinary.com",
  ].join(" ");

  return [
    "default-src 'self'",
    scriptSrc,
    workerSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https: *.supabase.co *.supabase.app res.cloudinary.com",
    "font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com",
    connectSrc,
    "media-src 'self' https://res.cloudinary.com",
    frameSrc,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.clerk.com",
    "upgrade-insecure-requests",
  ].join("; ");
}

const nextConfig: NextConfig = {
  experimental: {
    proxyClientMaxBodySize: 157286400,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "*.supabase.app",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [...securityHeaders, { key: "Content-Security-Policy", value: buildCsp() }],
      },
    ];
  },
};

export default nextConfig;
