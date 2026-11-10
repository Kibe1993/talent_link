"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

export function AuthQueryModal() {
  const params = useSearchParams();
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useAuth();
  const auth = params.get("auth");
  const account = params.get("account") === "employer" ? "employer" : params.get("account") === "candidate" ? "candidate" : null;

  useEffect(() => {
    if (!isLoaded || !account || (auth !== "sign-in" && auth !== "sign-up")) {
      return;
    }
    const done = auth === "sign-in" ? `/sign-in/${account}/continue` : `/get-started/${account}/continue`;
    if (isSignedIn) {
      window.location.assign(done);
      return;
    }
    const redirect = { forceRedirectUrl: done, fallbackRedirectUrl: done };
    if (auth === "sign-in") {
      void clerk.openSignIn(redirect);
    } else {
      void clerk.openSignUp(redirect);
    }
    window.history.replaceState(null, "", "/");
  }, [account, auth, clerk, isLoaded, isSignedIn]);

  return null;
}
