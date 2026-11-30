import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (!clerkConfigured) {
    return NextResponse.next();
  }

  const { clerkMiddleware, createRouteMatcher } = await import("@clerk/nextjs/server");
  const isProtected = createRouteMatcher([
    "/dashboard(.*)",
    "/candidate(.*)",
    "/employer(.*)",
    "/admin(.*)",
    "/account(.*)",
    "/checkout(.*)",
    "/jobs/new(.*)",
    "/testimony(.*)",
  ]);
  const handler = clerkMiddleware(async (auth) => {
    if (isProtected(request)) {
      await auth.protect();
    }
  });
  return handler(request, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
