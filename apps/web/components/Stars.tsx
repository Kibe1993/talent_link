import { Star, StarHalf } from "lucide-react";
import styles from "./Stars.module.css";

export function Stars({ rating }: { rating: number }) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  const empty = 5 - full - (half ? 1 : 0);

  return (
    <span className={styles.row} aria-label={`${rating.toFixed(1)} out of 5`}>
      {Array.from({ length: full }, (_, index) => (
        <Star key={`full-${index}`} size={16} fill="currentColor" aria-hidden="true" />
      ))}
      {half ? <StarHalf key="half" size={16} fill="currentColor" aria-hidden="true" /> : null}
      {Array.from({ length: empty }, (_, index) => (
        <Star key={`empty-${index}`} size={16} aria-hidden="true" />
      ))}
      <span className={styles.value}>{rating.toFixed(1)}</span>
    </span>
  );
}
