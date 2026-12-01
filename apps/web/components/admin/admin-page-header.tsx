import type { ReactNode } from "react";
import styles from "@/app/admin/page.module.css";

type AdminPageHeaderProps = {
  eyebrow?: string;
  title: string;
  lead?: string;
  actions?: ReactNode;
};

export function AdminPageHeader({ eyebrow, title, lead, actions }: AdminPageHeaderProps) {
  return (
    <div className={styles.header}>
      <div>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1 className={styles.title}>{title}</h1>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
      </div>
      {actions ? <div>{actions}</div> : null}
    </div>
  );
}