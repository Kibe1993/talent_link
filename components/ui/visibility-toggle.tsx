"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { toggleVisibilityAction } from "@/lib/marketplace/actions";
import { Button } from "./button";
import styles from "./visibility-toggle.module.css";

export type VisibilityToggleProps = {
  currentVisibility: "visible" | "hidden";
  profileStatus: string;
  daysSinceUpdate: number | null;
  isStale: boolean;
};

export function VisibilityToggle({ currentVisibility, profileStatus, daysSinceUpdate, isStale }: VisibilityToggleProps) {
  const [pending, startTransition] = useTransition();
  const [visibility, setVisibility] = useState(currentVisibility);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleToggle() {
    const next = visibility === "visible" ? "hidden" : "visible";
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const result = await toggleVisibilityAction(next);
      if (result.ok) {
        setVisibility(next);
        setSuccess(next === "visible" ? "Your profile is now visible to employers." : "Your profile is now hidden from search.");
      } else {
        setError(result.error ?? "Could not update visibility.");
      }
    });
  }

  const daysUntilAutoHide = daysSinceUpdate !== null ? 90 - daysSinceUpdate : null;
  const showAutoHideNotice = !isStale && daysUntilAutoHide !== null && daysUntilAutoHide <= 10 && daysUntilAutoHide > 0;

  return (
    <div className={styles.container}>
      <div className={styles.current}>
        {visibility === "visible" ? (
          <>
            <Eye size={20} aria-hidden="true" />
            <div>
              <p className={styles.stateLabel}>Your profile is visible</p>
              <p className={styles.stateDescription}>Employers can find you in search results.</p>
            </div>
          </>
        ) : (
          <>
            <EyeOff size={20} aria-hidden="true" />
            <div>
              <p className={styles.stateLabel}>Your profile is hidden</p>
              <p className={styles.stateDescription}>Your profile will not appear in employer search results.</p>
            </div>
          </>
        )}
      </div>

      {isStale ? (
        <div className={styles.staleAlert} role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <p>
            Your profile has not been updated for {daysSinceUpdate ?? "over 90"} days and is hidden
            from employer search. <a href="/candidate/profile?edit=1" className={styles.link}>Update your profile</a> to make it visible again.
          </p>
        </div>
      ) : showAutoHideNotice ? (
        <div className={styles.notice} role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <p>Your profile will be automatically hidden in {daysUntilAutoHide} days if not updated.</p>
        </div>
      ) : null}

      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {success ? <p role="status" className={styles.success}>{success}</p> : null}

      <Button
        type="button"
        variant={visibility === "visible" ? "outline" : "primary"}
        loading={pending}
        onClick={handleToggle}
        disabled={profileStatus === "draft"}
      >
        {visibility === "visible" ? "Hide profile" : "Make visible"}
      </Button>
      {profileStatus === "draft" ? (
        <p className={styles.draftHint}>Publish your profile first to control visibility.</p>
      ) : null}
    </div>
  );
}