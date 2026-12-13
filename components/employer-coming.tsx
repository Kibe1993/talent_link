import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./employer-coming.module.css";
import { Card } from "@/components/ui/card";

export type EmployerComingProps = {
  title: string;
  description: string;
  icon: LucideIcon;
  backLabel?: string;
  backHref?: string;
};

export function EmployerComing({ title, description, icon: Icon, backLabel = "Back to dashboard", backHref = "/employer/dashboard" }: EmployerComingProps) {
  return (
    <div className={shell.page}>
      <Link href={backHref} className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        {backLabel}
      </Link>
      <h1 className={shell.title}>{title}</h1>
      <p className={shell.lead}>{description}</p>
      <Card>
        <div className={styles.notice}>
          <Icon size={24} aria-hidden="true" />
          <div>
            <p className={styles.noticeTitle}>This section is coming soon.</p>
            <p className={styles.noticeBody}>
              We are building this feature. In the meantime, you can manage your company profile
              from the profile editor.
            </p>
            <Link href="/employer/profile" className={styles.profileLink}>
              Edit company profile
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}