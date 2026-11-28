import styles from "./stat-tile.module.css";

export type StatTileProps = {
  label: string;
  value: number | string;
  trend?: { direction: "up" | "down"; delta: string };
};

export function StatTile({ label, value, trend }: StatTileProps) {
  const displayValue = typeof value === "number" ? value.toString() : value;
  return (
    <div className={styles.tile}>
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