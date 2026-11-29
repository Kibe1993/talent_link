"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export function RouteChrome({
  publicHeader,
  authHeader,
  publicFooter,
  children,
}: {
  publicHeader: ReactNode;
  authHeader: ReactNode;
  publicFooter: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const dashboardRoute =
    pathname === "/candidate/dashboard" ||
    pathname === "/employer/dashboard" ||
    pathname === "/employer/search" ||
    /^\/admin(\/|$)/.test(pathname);
  const authRoute = /^\/(auth|register|get-started|sign-in|sign-up)(\/|$)/.test(pathname);

  return (
    <>
      {dashboardRoute ? null : authRoute ? authHeader : publicHeader}
      <main className="site-main">{children}</main>
      {dashboardRoute || authRoute ? null : publicFooter}
    </>
  );
}
