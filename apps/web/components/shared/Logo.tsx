import Link from "next/link";
import { UsersRound } from "lucide-react";
import styles from "./Logo.module.css";

type LogoProps = {
  href?: string;
  className?: string;
};

export function Logo({ href = "/", className }: LogoProps) {
  return (
    <Link
      className={[styles.logo, className ?? ""].filter(Boolean).join(" ")}
      href={href}
      aria-label="Talent Link home"
    >
      <UsersRound className={styles.mark} aria-hidden="true" strokeWidth={2.7} />
      <span className={styles.copy}>
        <span className={styles.name}>TALENT LINK</span>
        <span className={styles.tagline}>Find talent. Create opportunity.</span>
      </span>
    </Link>
  );
}
