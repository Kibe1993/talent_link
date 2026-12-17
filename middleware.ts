import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import type { NextRequest } from "next/server";

const isProtected = createRouteMatcher([
  "/dashboard(.*)",
  "/candidate(.*)",
  "/employer(.*)",
  "/admin(.*)",
  "/account(.*)",
  "/checkout(.*)",
  "/jobs/new(.*)",
  "/testimony(.*)",
  "/api/v1/applications(.*)",
  "/api/v1/candidates(.*)",
  "/api/v1/notifications(.*)",
  "/api/v1/screening-payments(.*)",
  "/api/v1/messages(.*)",
  "/api/v1/employer-profile(.*)",
  "/api/v1/candidate-profile(.*)",
  "/api/v1/events(.*)",
  "/api/v1/entitlements(.*)",
  "/api/v1/payments(.*)",
  "/api/v1/admin(.*)",
]);


const isAdminRoute = createRouteMatcher([
  "/admin(.*)",
]);

function getAllowedOrigins(): string[] {
  const raw = process.env.WEB_ORIGIN ?? "";
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

function isSameOrigin(request: NextRequest, origin: string): boolean {
  const host = request.headers.get("host");
  if (!host) return false;
  const originHost = (() => {
    try {
      return new URL(origin).host;
    } catch {
      return null;
    }
  })();
  return originHost === host;
}

function enforceCors(request: NextRequest): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  if (isSameOrigin(request, origin)) return null;
  const allowed = getAllowedOrigins();
  if (allowed.includes(origin)) {
    const response = NextResponse.next();
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    response.headers.set("Access-Control-Max-Age", "86400");
    return response;
  }
  return NextResponse.json(
    { type: "about:blank", title: "Forbidden", status: 403, detail: "Origin not allowed.", code: "forbidden" },
    { status: 403, headers: { "Content-Type": "application/problem+json" } },
  );
}

export default clerkMiddleware(async (auth, request) => {
  const corsResponse = enforceCors(request);
  if (corsResponse) return corsResponse;

  if (request.method === "OPTIONS") {
    return NextResponse.next();
  }

  if (isProtected(request)) {
    if (isAdminRoute(request)) {
      auth.protect({ unauthenticatedUrl: "/sign-in?redirect_url=/admin" });
    } else {
      auth.protect();
    }
  }

});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};