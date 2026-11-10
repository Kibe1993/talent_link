import type { Metadata } from "next";
import { Suspense } from "react";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { AuthQueryModal } from "@/components/AuthQueryModal";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-sans",
});

const serif = Fraunces({
  subsets: ["latin"],
  variable: "--font-serif",
});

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
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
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
            {shell}
          </ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
