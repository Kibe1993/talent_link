"use client";

import { useTransition } from "react";
import { deleteAccount } from "@/lib/marketplace/actions";
import styles from "./delete-account.module.css";

export function DeleteAccountButton() {
  const [pending, startTransition] = useTransition();

  function handleClick() {
    const confirmed = window.confirm(
      "Are you sure you want to delete your account? This action cannot be undone. All your profiles, applications, and data will be permanently removed.",
    );
    if (!confirmed) return;
    startTransition(async () => {
      await deleteAccount();
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className={styles.deleteButton}
    >
      {pending ? "Deleting..." : "Delete my account"}
    </button>
  );
}