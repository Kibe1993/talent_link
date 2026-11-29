import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import styles from "./StatCard.module.css";

type StatCardProps = {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: "primary" | "accent";
  className?: string;
};

export function StatCard({ label, value, icon: Icon, tone = "primary", className }: StatCardProps) {
  return (
    <article className={[styles.card, className ?? ""].filter(Boolean).join(" ")}>
      <Icon className={[styles.icon, styles[tone]].join(" ")} aria-hidden="true" />
      <strong className={styles.value}>{value}</strong>
      <span className={styles.label}>{label}</span>
    </article>
  );
}
