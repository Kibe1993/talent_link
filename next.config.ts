import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

function buildCsp(): string {
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  const clerkOrigin = clerkKey.includes("clerk.")
    ? `https://${clerkKey.replace("pk_", "").split(".")[0]}.clerk.com`
    : "https://*.clerk.accounts.dev";

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${clerkOrigin} https://*.clerk.accounts.dev`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https: *.supabase.co *.supabase.app res.cloudinary.com",
    "font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com",
    `connect-src 'self' https://*.clerk.com ${clerkOrigin} https://*.clerk.accounts.dev https://*.supabase.co https://*.supabase.app https://res.cloudinary.com https://api.cloudinary.com`,
    "media-src 'self' https://res.cloudinary.com",
    "frame-src 'self' https://*.clerk.com",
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
