"use client";

import { useState, useTransition } from "react";
import { updateNotificationPreferencesAction } from "@/lib/marketplace/actions";
import type { NotificationCategory, NotificationPreferences } from "@/lib/candidate-settings/types";
import styles from "./sections.module.css";

export type NotificationPreferencesSectionProps = {
  preferences: NotificationPreferences;
};

const CATEGORIES: ReadonlyArray<{ key: NotificationCategory; label: string; description: string }> = [
  { key: "job_alerts", label: "Job alerts", description: "Get notified when new jobs match your profile." },
  { key: "messages", label: "Messages", description: "Get notified when employers send you messages." },
  { key: "marketing", label: "Marketing", description: "Receive product updates and promotional content." },
];

export function NotificationPreferencesSection({ preferences }: NotificationPreferencesSectionProps) {
  const [pending, startTransition] = useTransition();
  const [prefs, setPrefs] = useState<NotificationPreferences>(preferences);
  const [error, setError] = useState<string | null>(null);

  function handleToggle(category: NotificationCategory, enabled: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await updateNotificationPreferencesAction({ category, enabled });
      if (result.ok) {
        setPrefs((prev) => ({ ...prev, [category]: enabled }));
      } else {
        setError(result.error ?? "Could not save preference.");
      }
    });
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Notification preferences</h2>
      <p className={styles.sectionDescription}>
        Choose which notifications you want to receive.
      </p>

      {CATEGORIES.map(({ key, label, description }) => (
        <div className={styles.toggleRow} key={key}>
          <div>
            <p className={styles.toggleLabel}>{label}</p>
            <p className={styles.toggleDescription}>{description}</p>
          </div>
          <label className={styles.switch}>
            <input
              type="checkbox"
              className={styles.switchInput}
              checked={prefs[key]}
              disabled={pending}
              onChange={(e) => handleToggle(key, e.target.checked)}
              aria-label={label}
            />
            <span className={styles.switchSlider} />
          </label>
        </div>
      ))}

      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
    </section>
  );
}