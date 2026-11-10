"use client";

import { useClerk } from "@clerk/nextjs";

export function ClerkModalButton({
  mode,
  role,
  className,
  children,
}: {
  mode: "sign-in" | "sign-up";
  role?: "candidate" | "employer";
  className?: string;
  children: React.ReactNode;
}) {
  const clerk = useClerk();

  return (
    <button
      className={className}
      type="button"
      onClick={() => {
        if (mode === "sign-in") {
          clerk.openSignIn();
          return;
        }
        clerk.openSignUp(role ? { unsafeMetadata: { role } } : {});
      }}
    >
      {children}
    </button>
  );
}
