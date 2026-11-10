import Link from "next/link";
import { clerkConfigured } from "@/lib/config";
import { ClerkModalButton } from "./ClerkModalButton";

export function AuthLink({
  mode,
  role,
  href,
  className,
  children,
}: {
  mode: "sign-in" | "sign-up";
  role?: "candidate" | "employer";
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (!clerkConfigured) {
    return (
      <Link className={className} href={href}>
        {children}
      </Link>
    );
  }

  return (
    <ClerkModalButton mode={mode} role={role} className={className}>
      {children}
    </ClerkModalButton>
  );
}
