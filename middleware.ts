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

const isEmployerRoute = createRouteMatcher([
  "/employer(.*)",
  "/hire(.*)",
  "/find-talent(.*)",
]);

const isCandidateRoute = createRouteMatcher([
  "/candidate(.*)",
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

  const { userId, sessionClaims } = await auth();
  if (!userId) return;
  const role = (sessionClaims as { publicMetadata?: { role?: string } } | null)?.publicMetadata?.role ?? "";

  // Role-based redirects only apply when the role is definitively known in
  // Clerk session metadata (candidate or employer). When the role metadata is
  // empty — which happens before onboarding completes, after an account switch
  // (metadata synced asynchronously), or right after saving onboarding (JWT
  // may not have refreshed yet) — defer to page-level requireCandidate/
  // requireEmployer checks, which read the authoritative DB/file store where
  // the role is always current. Redirecting to /get-started here would bounce
  // an employer who just saved their profile to the role chooser instead of
  // their dashboard.
  if (role !== "candidate" && role !== "employer") return;

  if (isEmployerRoute(request) && role !== "employer") {
    return NextResponse.redirect(new URL("/candidate/dashboard", request.url));
  }
  if (isCandidateRoute(request) && role !== "candidate") {
    return NextResponse.redirect(new URL("/employer/dashboard", request.url));
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};