import { type ReactNode } from "react";
import styles from "./empty-state.module.css";

export type EmptyStateProps = {
  title: string;
  description?: string;
  action?: { label: string; href?: string; onClick?: () => void };
  icon?: ReactNode;
};

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className={styles.container}>
      {icon ? <div className={styles.icon}>{icon}</div> : null}
      <h3 className={styles.title}>{title}</h3>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action ? (
        action.href ? (
          <a href={action.href} className={styles.action}>
            {action.label}
          </a>
        ) : (
          <button onClick={action.onClick} className={styles.action}>
            {action.label}
          </button>
        )
      ) : null}
    </div>
  );
}