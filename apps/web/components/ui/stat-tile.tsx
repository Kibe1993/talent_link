import type { ReactNode } from "react";
import styles from "./stat-tile.module.css";

export type StatTileProps = {
  label: string;
  value: number | string;
  icon?: ReactNode;
  trend?: { direction: "up" | "down"; delta: string };
  className?: string;
};

export function StatTile({ label, value, icon, trend, className }: StatTileProps) {
  const displayValue = typeof value === "number" ? value.toString() : value;
  return (
    <div className={[styles.tile, className].filter(Boolean).join(" ")}>
      {icon ? <span className={styles.icon}>{icon}</span> : null}
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{displayValue}</span>
      {trend ? (
        <span className={[styles.trend, trend.direction === "down" ? styles.trendDown : ""].filter(Boolean).join(" ")}>
          {trend.direction === "up" ? "↑" : "↓"} {trend.delta}
        </span>
      ) : null}
    </div>
  );
}
