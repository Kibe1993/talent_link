"use client";

import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./disclosure.module.css";

export type DisclosureProps = {
  summary: string;
  children: ReactNode;
  defaultOpen?: boolean;
};

export function Disclosure({ summary, children, defaultOpen = false }: DisclosureProps) {
  return (
    <details className={styles.disclosure} open={defaultOpen}>
      <summary className={styles.summary}>
        <span>{summary}</span>
        <ChevronDown className={styles.chevron} size={18} aria-hidden="true" />
      </summary>
      <div className={styles.content}>{children}</div>
    </details>
  );
}