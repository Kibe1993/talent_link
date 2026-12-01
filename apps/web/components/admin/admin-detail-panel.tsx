import type { ReactNode } from "react";
import styles from "./admin-detail-panel.module.css";

type AdminDetailPanelProps = {
  main: ReactNode;
  aside?: ReactNode;
};

export function AdminDetailPanel({ main, aside }: AdminDetailPanelProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.main}>{main}</div>
      {aside ? <aside className={styles.aside}>{aside}</aside> : null}
    </div>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export function DetailField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
    </div>
  );
}