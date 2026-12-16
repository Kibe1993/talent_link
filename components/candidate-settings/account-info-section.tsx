"use client";

import { useState, useTransition } from "react";
import { updateCandidateAccountInfo } from "@/lib/marketplace/actions";
import { Button } from "@/components/ui/button";
import styles from "./sections.module.css";

export type AccountInfoSectionProps = {
  name: string;
  email: string;
  phone: string;
};

export function AccountInfoSection({ name, email, phone }: AccountInfoSectionProps) {
  const [pending, startTransition] = useTransition();
  const [formName, setFormName] = useState(name);
  const [formPhone, setFormPhone] = useState(phone);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleSubmit() {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const result = await updateCandidateAccountInfo({ name: formName, phone: formPhone });
      if (result.ok) {
        setSuccess("Account information updated.");
      } else {
        setError(result.error ?? "Could not save changes.");
      }
    });
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Account information</h2>
      <p className={styles.sectionDescription}>
        Update your display name and phone number. Your email is managed by Clerk and cannot be changed here.
      </p>

      <div className={styles.formRow}>
        <label className={styles.label} htmlFor="settings-name">Name</label>
        <input
          id="settings-name"
          className={styles.input}
          type="text"
          value={formName}
          onChange={(e) => setFormName(e.target.value)}
          maxLength={120}
          autoComplete="name"
        />
      </div>

      <div className={styles.formRow}>
        <label className={styles.label} htmlFor="settings-email">Email</label>
        <input
          id="settings-email"
          className={`${styles.input} ${styles.inputReadonly}`}
          type="email"
          value={email}
          readOnly
          autoComplete="email"
        />
        <p className={styles.hint}>Managed by Clerk. Use the Security section to change your email.</p>
      </div>

      <div className={styles.formRow}>
        <label className={styles.label} htmlFor="settings-phone">Phone</label>
        <input
          id="settings-phone"
          className={styles.input}
          type="tel"
          value={formPhone}
          onChange={(e) => setFormPhone(e.target.value)}
          maxLength={20}
          autoComplete="tel"
        />
      </div>

      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {success ? <p className={styles.successText} role="status">{success}</p> : null}

      <div className={styles.buttonRow}>
        <Button type="button" onClick={handleSubmit} loading={pending}>
          Save changes
        </Button>
      </div>
    </section>
  );
}