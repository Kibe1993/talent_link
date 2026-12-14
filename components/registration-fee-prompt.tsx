"use client";

import { useState, useTransition } from "react";
import { beginRegistrationPayment } from "@/lib/marketplace/actions";
import styles from "./registration-fee-prompt.module.css";

export type RegistrationFeePromptProps = {
  feeKes: number;
};

export function RegistrationFeePrompt({ feeKes }: RegistrationFeePromptProps) {
  const [provider, setProvider] = useState<"paypal" | "mpesa">("mpesa");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit() {
    setError("");
    if (provider === "mpesa" && !phone.trim()) {
      setError("Enter your M-Pesa phone number.");
      return;
    }
    startTransition(async () => {
      const result = await beginRegistrationPayment({
        provider,
        phone: provider === "mpesa" ? phone.trim() : null,
      });
      if (result.ok) {
        window.location.href = result.checkoutUrl;
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className={styles.prompt}>
      <h2 className={styles.title}>Pay the registration fee</h2>
      <p className={styles.description}>
        Pay a one-time registration fee of <strong>KES {feeKes.toLocaleString()}</strong> to unlock job applications.
        This is a single, non-recurring payment.
      </p>
      <div className={styles.providerSelector}>
        <button
          type="button"
          className={`${styles.providerBtn} ${provider === "mpesa" ? styles.providerBtnActive : ""}`}
          onClick={() => setProvider("mpesa")}
        >
          M-Pesa
        </button>
        <button
          type="button"
          className={`${styles.providerBtn} ${provider === "paypal" ? styles.providerBtnActive : ""}`}
          onClick={() => setProvider("paypal")}
        >
          PayPal
        </button>
      </div>
      {provider === "mpesa" ? (
        <label className={styles.phoneLabel}>
          M-Pesa phone number
          <input
            type="tel"
            inputMode="tel"
            placeholder="0712 000 111"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={styles.phoneInput}
          />
        </label>
      ) : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button
        type="button"
        className={styles.payBtn}
        disabled={pending}
        onClick={handleSubmit}
      >
        {pending ? "Processing..." : `Pay KES ${feeKes.toLocaleString()}`}
      </button>
    </div>
  );
}