import { type ReactNode } from "react";
import { Check, Crown, type LucideIcon } from "lucide-react";
import styles from "./badge.module.css";

export type BadgeTone = "success" | "verified" | "warning" | "info" | "danger" | "neutral" | "copper" | "bronze" | "silver" | "gold";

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
      {tone === "verified" ? (
        <Check size={12} aria-hidden="true" />
      ) : tone === "bronze" || tone === "silver" || tone === "gold" ? (
        <Crown size={12} aria-hidden="true" />
      ) : Icon ? (
        <Icon size={14} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}
