import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import styles from "./admin-table.module.css";

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
};

type AdminTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  emptyTitle?: string;
  emptyDescription?: string;
  actions?: (row: T) => ReactNode;
};

export function AdminTable<T>({ columns, rows, emptyTitle, emptyDescription, actions }: AdminTableProps<T>) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle ?? "No results"} description={emptyDescription} />;
  }
  return (
    <div className={styles.container}>
      <table className={styles.table}>
        <thead className={styles.thead}>
          <tr>
            {columns.map((col) => (
              <th key={col.key} className={styles.th}>{col.header}</th>
            ))}
            {actions ? <th className={styles.th}>Actions</th> : null}
          </tr>
        </thead>
        <tbody className={styles.tbody}>
          {rows.map((row, index) => (
            <tr key={index} className={styles.tr}>
              {columns.map((col) => (
                <td key={col.key} className={styles.td}>
                  {col.render ? col.render(row) : null}
                </td>
              ))}
              {actions ? <td className={styles.actions}>{actions(row)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}