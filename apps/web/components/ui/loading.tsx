import { Loader2 } from "lucide-react";
import styles from "./loading.module.css";

export type LoadingProps = {
  label?: string;
  inline?: boolean;
};

export function Loading({ label, inline = false }: LoadingProps) {
  if (inline) {
    return (
      <span className={styles.inline}>
        <Loader2 className={styles.spinner} aria-hidden="true" />
        {label ? <span className={styles.label}>{label}</span> : null}
      </span>
    );
  }
  return (
    <div className={styles.block}>
      <Loader2 className={styles.spinnerLarge} aria-hidden="true" />
      {label ? <p className={styles.label}>{label}</p> : null}
    </div>
  );
}