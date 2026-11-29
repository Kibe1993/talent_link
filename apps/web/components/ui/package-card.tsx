import { type ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import type { Package } from "@/lib/marketplace/packages";
import { Badge } from "./badge";
import styles from "./package-card.module.css";

export type PackageCardProps = {
  pkg: Package;
  oneTimeMessage: string;
  cta?: { label: string; href: string };
  footer?: ReactNode;
  current?: boolean;
  visualTier?: "bronze" | "silver" | "gold";
};

export function PackageCard({ pkg, oneTimeMessage, cta, footer, current = false, visualTier }: PackageCardProps) {
  const durationLabel = pkg.accessDurationDays >= 365
    ? `${Math.round(pkg.accessDurationDays / 365)} year${pkg.accessDurationDays >= 730 ? "s" : ""}`
    : `${pkg.accessDurationDays} days`;
  const unlockLabel = pkg.contactUnlockLimit === -1
    ? "Unlimited contact unlocks"
    : `${pkg.contactUnlockLimit} contact unlock${pkg.contactUnlockLimit === 1 ? "" : "s"}`;

  const tier = visualTier ?? (/silver/i.test(pkg.name) ? "silver" : /gold/i.test(pkg.name) ? "gold" : /bronze/i.test(pkg.name) ? "bronze" : "standard");

  return (
    <article className={styles.card} data-tier={tier}>
      <header className={styles.header}>
        <h3 className={styles.name}>{pkg.name}</h3>
        {current ? <Badge tone="success">Current plan</Badge> : null}
      </header>
      <div className={styles.priceRow}>
        <span className={styles.price}>Ksh {pkg.priceKes.toLocaleString("en-KE")}</span>
        <span className={styles.duration}>{durationLabel}</span>
      </div>
      <p className={styles.oneTime}>{oneTimeMessage}</p>
      <ul className={styles.features}>
        <li className={styles.feature}>
          <Check size={16} aria-hidden="true" /> {unlockLabel}
        </li>
        {pkg.permittedFeatures.map((feature) => (
          <li key={feature} className={styles.feature}>
            <Check size={16} aria-hidden="true" /> {feature}
          </li>
        ))}
      </ul>
      {cta ? (
        <a href={cta.href} className={styles.cta}>
          {cta.label}
        </a>
      ) : footer ? (
        footer
      ) : (
        <span className={styles.lockedCta}>
          <Lock size={14} aria-hidden="true" /> Sign in as employer to purchase
        </span>
      )}
    </article>
  );
}
