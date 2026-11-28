import { type ReactNode } from "react";
import styles from "./card.module.css";

export type CardElevation = "flat" | "sm" | "md" | "lg";

export type CardProps = {
  children: ReactNode;
  elevation?: CardElevation;
  padding?: "none" | "sm" | "md" | "lg";
  className?: string;
};

export function Card({ children, elevation = "sm", padding = "md", className }: CardProps) {
  const classes = [styles.card, styles[`elevation-${elevation}`], styles[`padding-${padding}`], className ?? ""]
    .filter(Boolean)
    .join(" ");
  return <div className={classes}>{children}</div>;
}