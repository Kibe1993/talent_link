"use client";

import { useState, useTransition } from "react";
import { CreditCard, Smartphone, Loader2 } from "lucide-react";
import styles from "./payment-provider-select.module.css";

export type PaymentProvider = "paypal" | "mpesa";

export interface PaymentProviderSelectProps {
  feeAmountCents: number;
  currency: string;
  onSubmit: (provider: PaymentProvider, phone: string | null) => void;
  disabled: boolean;
}

function formatFee(cents: number, currency: string): string {
  const value = (cents / 100).toFixed(2);
  return `${currency} ${value}`;
}

const PHONE_PATTERN = /^254[17]\d{8}$/;

export function PaymentProviderSelect({
  feeAmountCents,
  currency,
  onSubmit,
  disabled,
}: PaymentProviderSelectProps) {
  const [provider, setProvider] = useState<PaymentProvider>("mpesa");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit() {
    setError(null);
    if (provider === "mpesa") {
      const normalized = phone.replace(/\D/g, "");
      if (!PHONE_PATTERN.test(normalized)) {
        setError("Enter a valid Safaricom number in the format 2547XXXXXXXX.");
        return;
      }
    }
    startTransition(() => {
      onSubmit(provider, provider === "mpesa" ? phone.replace(/\D/g, "") : null);
    });
  }

  const busy = pending || disabled;

  return (
    <div className={styles.container}>
      <div className={styles.feeRow}>
        <span className={styles.feeLabel}>Publication fee</span>
        <span className={styles.feeValue}>{formatFee(feeAmountCents, currency)}</span>
      </div>
      <p className={styles.note}>Pay a one-time fee to publish your profile to employers.</p>
      <div className={styles.options}>
        <button
          type="button"
          className={[styles.option, provider === "mpesa" ? styles.optionActive : ""].filter(Boolean).join(" ")}
          onClick={() => setProvider("mpesa")}
          disabled={busy}
          aria-pressed={provider === "mpesa"}
        >
          <Smartphone size={20} aria-hidden="true" />
          <span>M-Pesa</span>
        </button>
        <button
          type="button"
          className={[styles.option, provider === "paypal" ? styles.optionActive : ""].filter(Boolean).join(" ")}
          onClick={() => setProvider("paypal")}
          disabled={busy}
          aria-pressed={provider === "paypal"}
        >
          <CreditCard size={20} aria-hidden="true" />
          <span>PayPal</span>
        </button>
      </div>
      {provider === "mpesa" ? (
        <label className={styles.phoneField}>
          <span className={styles.phoneLabel}>Safaricom phone number</span>
          <input
            type="tel"
            inputMode="numeric"
            placeholder="254712345678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={busy}
            required
          />
        </label>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <button type="button" className={styles.submitButton} onClick={handleSubmit} disabled={busy}>
        {pending ? <Loader2 size={18} className={styles.spinner} aria-hidden="true" /> : null}
        {pending ? "Redirecting…" : `Pay ${formatFee(feeAmountCents, currency)} & publish`}
      </button>
    </div>
  );
}