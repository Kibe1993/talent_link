import { type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import styles from "./badge.module.css";

export type BadgeTone = "success" | "warning" | "info" | "danger" | "neutral" | "copper";

export type BadgeProps = {
  tone?: BadgeTone;
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
};

export function Badge({ tone = "neutral", children, icon: Icon, className }: BadgeProps) {
  const classes = [styles.badge, styles[tone], className ?? ""].filter(Boolean).join(" ");
  return (
    <span className={classes}>
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}