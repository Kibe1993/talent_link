import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { ClientProviders } from "@/components/ClientProviders";
import { AuthQueryModal } from "@/components/AuthQueryModal";
import { RouteChrome } from "@/components/RouteChrome";
import { AuthNavbar } from "@/components/shared/AuthNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { clerkConfigured } from "@/lib/config";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import "@fontsource-variable/inter";

export const metadata: Metadata = {
  title: {
    default: "Talent Link | Find talent. Create opportunity.",
    template: "%s | Talent Link",
  },
  description: "Connect skilled professionals, artisans, and employers across Kenya with Talent Link.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FBF4E9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const shell = (
    <RouteChrome
      publicHeader={<SiteHeader />}
      authHeader={<AuthNavbar loginHref="/sign-in" />}
      publicFooter={<SiteFooter />}
    >
      {children}
    </RouteChrome>
  );

  return (
    <html lang="en">
      <body>
        {clerkConfigured ? (
          <ClerkProvider
            publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
            signInFallbackRedirectUrl="/"
            signUpFallbackRedirectUrl="/"
            appearance={{
              variables: {
                colorPrimary: "var(--color-primary)",
                colorBackground: "var(--color-card)",
                borderRadius: "var(--radius-input)",
              },
            }}
          >
            <Suspense fallback={null}>
              <AuthQueryModal />
            </Suspense>
            <ClientProviders>{shell}</ClientProviders>
          </ClerkProvider>
        ) : (
          <ClientProviders>{shell}</ClientProviders>
        )}
      </body>
    </html>
  );
}
