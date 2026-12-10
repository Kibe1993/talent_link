"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styles from "./notifications.module.css";

export function MarkReadButton({ notificationId }: { notificationId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);

  function handleClick() {
    if (done) return;
    startTransition(async () => {
      try {
        await fetch(`/api/v1/notifications/${notificationId}/read`, { method: "PATCH" });
        setDone(true);
        router.refresh();
      } catch {
        setDone(false);
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending || done}
      className={styles.markReadButton}
    >
      {done ? "Read" : "Mark as read"}
    </button>
  );
}