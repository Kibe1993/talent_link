"use client";

import { forwardRef, useId, type SelectHTMLAttributes } from "react";
import styles from "./input.module.css";

export type SelectOption = { value: string; label: string };

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
  options?: SelectOption[];
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, required, id, options, children, className, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;

  return (
    <div className={styles.field}>
      {label ? (
        <label htmlFor={selectId} className={styles.label}>
          {label}
          {required ? <span className={styles.required} aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      <select
        ref={ref}
        id={selectId}
        className={[styles.input, error ? styles.inputError : "", className ?? ""].filter(Boolean).join(" ")}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        {...rest}
      >
        {options ? options.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>) : children}
      </select>
      {hint && !error ? <p id={hintId} className={styles.hint}>{hint}</p> : null}
      {error ? <p id={errorId} className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
});