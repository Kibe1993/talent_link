"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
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
  const [scrolled, setScrolled] = useState(false);
  const isHome = pathname === "/";

  useEffect(() => {
    if (!isHome) return;

    const updateScroll = () => setScrolled(window.scrollY > 40);
    const frame = window.requestAnimationFrame(updateScroll);
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateScroll);
    };
  }, [isHome]);

  const dashboardRoute =
    pathname === "/candidate/dashboard" ||
    pathname === "/employer/dashboard" ||
    pathname === "/employer/search" ||
    /^\/admin(\/|$)/.test(pathname);
  const authRoute = /^\/(auth|register|get-started|sign-in|sign-up)(\/|$)/.test(pathname);

  return (
    <>
      {dashboardRoute ? null : authRoute ? authHeader : isHome ? <div className={scrolled ? "home-header is-scrolled" : "home-header"}>{publicHeader}</div> : publicHeader}
      <main className="site-main">{children}</main>
      {dashboardRoute || authRoute ? null : publicFooter}
    </>
  );
}
