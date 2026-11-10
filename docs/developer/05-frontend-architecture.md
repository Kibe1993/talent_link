# Frontend architecture

The UI is the Next.js App Router. `app/layout.tsx` loads fonts, the header, and the footer. When `clerkConfigured` is true (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`), the shell is wrapped in `ClerkProvider`. The provider is inside `body`.

## Server and client components

Pages that read the store or Clerk are async server components (`force-dynamic` where the data must not be cached). They call `getViewer()` and query helpers. They do not fetch `store.json` from the browser.

Client components are the ones that need a click handler or Clerk's browser SDK:

- `ClerkModalButton` calls `clerk.openSignIn` or `clerk.openSignUp`.
- `OpenClerkModal` opens the same windows when `/sign-in` or `/get-started` loads.
- `AuthLink` renders the modal button when Clerk is configured, otherwise a normal link.
- Forms (`SignInForm`, `RegisterForm`, `ProfileForm`, `JobForm`, `ContactForm`, `TestimonyForm`, `HireFilters`) use client state or server actions.

`SiteHeader` is a server component. It renders Clerk's server `Show` for signed-in and signed-out, because the client `SignedOut` component was removed in Clerk Core 3 and throws.

## CSS

CSS Modules only. Tokens are in `app/globals.css`. Page columns use `width: 80%` in the header, footer, home sections, and `shell.module.css`. There is no 1200px cap.

## Adding a page

1. Add `app/<route>/page.tsx` as a server component.
2. Put copy in `messages/en.json` and read it with `t()`.
3. If the page needs a signed-in user, call `getViewer()` and redirect or show a message. Do not trust a hidden form field for role or subscription.
4. Style with a CSS module. Use `shell.page` when the page should match the 80 percent column.

## Adding a form

Follow `ProfileForm`: a client component posts a server action. The action in `actions.ts` checks the viewer, validates, and calls the store. Return or redirect with an error code. Do not write `store.json` from the client.

## State

There is no global client store. Search filters are URL query parameters. The viewer is loaded on each server render from Clerk plus the JSON file.

## Route protection

`/dashboard` is the only path Clerk middleware protects. `/account`, `/get-hired`, `/jobs/new`, checkout, and the resume route each check the viewer themselves. A new private page must do the same. Middleware will not do it for you.
