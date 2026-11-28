"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./pagination.module.css";

export type PaginationProps = {
  page: number;
  totalPages: number;
  hasMore: boolean;
  onPrev: () => void;
  onNext: () => void;
};

export function Pagination({ page, totalPages, hasMore, onPrev, onNext }: PaginationProps) {
  if (totalPages <= 1 && !hasMore) return null;
  return (
    <div className={styles.container}>
      <button
        className={styles.button}
        onClick={onPrev}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        <ChevronLeft size={18} />
        <span>Previous</span>
      </button>
      <span className={styles.pageInfo}>
        Page {page}{totalPages > 1 ? ` of ${totalPages}` : ""}
      </span>
      <button
        className={styles.button}
        onClick={onNext}
        disabled={!hasMore}
        aria-label="Next page"
      >
        <span>Next</span>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}