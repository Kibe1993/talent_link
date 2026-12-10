"use client";

import { GlobalError } from "@/components/boundaries/GlobalError";

export default function GlobalErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <GlobalError error={error} reset={reset} />;
}