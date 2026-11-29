import { useId, type ReactNode } from "react";
import styles from "./SectionCard.module.css";

type SectionCardProps = {
  title: string;
  children: ReactNode;
  description?: string;
  action?: ReactNode;
  className?: string;
};

export function SectionCard({ title, children, description, action, className }: SectionCardProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <section
      className={[styles.card, className ?? ""].filter(Boolean).join(" ")}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h3 className={styles.title} id={titleId}>{title}</h3>
          {description ? <p className={styles.description} id={descriptionId}>{description}</p> : null}
        </div>
        {action ? <div className={styles.action}>{action}</div> : null}
      </header>
      <div className={styles.content}>{children}</div>
    </section>
  );
}
