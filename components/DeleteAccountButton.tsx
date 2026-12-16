"use client";

import { useState, useTransition } from "react";
import { deleteAccount } from "@/lib/marketplace/actions";
import styles from "./delete-account.module.css";

export function DeleteAccountButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    const confirmed = window.confirm(
      "Are you sure you want to delete your account? This action cannot be undone. All your profiles, applications, and data will be permanently removed.",
    );
    if (!confirmed) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteAccount();
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  return (
    <div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className={styles.deleteButton}
      >
        {pending ? "Deleting..." : "Delete my account"}
      </button>
    </div>
  );
}