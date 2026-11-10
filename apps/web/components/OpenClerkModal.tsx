"use client";

import { useClerk } from "@clerk/nextjs";
import { useEffect } from "react";

export function OpenClerkModal({
  mode,
  role,
}: {
  mode: "sign-in" | "sign-up";
  role?: "candidate" | "employer";
}) {
  const clerk = useClerk();

  useEffect(() => {
    if (!clerk.loaded) {
      return;
    }
    if (mode === "sign-in") {
      clerk.openSignIn();
      return;
    }
    clerk.openSignUp(role ? { unsafeMetadata: { role } } : {});
  }, [clerk, mode, role]);

  return null;
}
