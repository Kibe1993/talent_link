"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./pagination.module.css";

export type PaginationProps = {
  page: number;
  totalPages: number;
  hasMore: boolean;
  prevHref: string | null;
  nextHref: string | null;
};

export function Pagination({ page, totalPages, hasMore, prevHref, nextHref }: PaginationProps) {
  if (totalPages <= 1 && !hasMore) return null;
  return (
    <div className={styles.container}>
      {prevHref !== null ? (
        <Link href={prevHref} className={styles.button} aria-label="Previous page">
          <ChevronLeft size={18} />
          <span>Previous</span>
        </Link>
      ) : (
        <button className={styles.button} disabled aria-label="Previous page">
          <ChevronLeft size={18} />
          <span>Previous</span>
        </button>
      )}
      <span className={styles.pageInfo}>
        Page {page}{totalPages > 1 ? ` of ${totalPages}` : ""}
      </span>
      {nextHref !== null ? (
        <Link href={nextHref} className={styles.button} aria-label="Next page">
          <span>Next</span>
          <ChevronRight size={18} />
        </Link>
      ) : (
        <button className={styles.button} disabled aria-label="Next page">
          <span>Next</span>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}