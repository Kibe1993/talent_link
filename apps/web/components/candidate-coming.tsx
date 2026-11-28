import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./candidate-coming.module.css";
import { Card } from "@/components/ui/card";

export type CandidateComingProps = {
  title: string;
  description: string;
  icon: LucideIcon;
  backLabel?: string;
  backHref?: string;
};

export function CandidateComing({ title, description, icon: Icon, backLabel = "Back to dashboard", backHref = "/candidate/dashboard" }: CandidateComingProps) {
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
              We are building this feature. In the meantime, you can manage your profile information
              from the profile editor.
            </p>
            <Link href="/candidate/profile" className={styles.profileLink}>
              Edit your profile
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}