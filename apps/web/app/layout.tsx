import type { Metadata } from "next";
import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { ClientProviders } from "@/components/ClientProviders";
import { AuthQueryModal } from "@/components/AuthQueryModal";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/newsreader";

export const metadata: Metadata = {
  title: t("meta.title"),
  description: t("meta.description"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const shell = (
    <>
      <SiteHeader />
      <main className="site-main">{children}</main>
      <SiteFooter />
    </>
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
                colorPrimary: "#1e4d42",
                colorBackground: "#fffcf8",
                borderRadius: "0.75rem",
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
