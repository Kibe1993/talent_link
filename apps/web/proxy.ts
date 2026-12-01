import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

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

export default clerkMiddleware((auth, request) => {
  if (isProtected(request)) {
    if (request.nextUrl.pathname.startsWith("/admin")) {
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
