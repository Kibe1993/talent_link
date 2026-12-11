import styles from "./required-label.module.css";

export type RequiredLabelProps = {
  label: string;
  required?: boolean;
  htmlFor?: string;
};

export function RequiredLabel({ label, required = false, htmlFor }: RequiredLabelProps) {
  return (
    <label htmlFor={htmlFor} className={styles.label}>
      {label}
      {required ? <span className={styles.required} aria-hidden="true">*</span> : null}
    </label>
  );
}