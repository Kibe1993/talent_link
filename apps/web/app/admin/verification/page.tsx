import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { FileCheck } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminVerificationPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Verification queue</h1>
        <p className={styles.lead}>Review pending candidate verification submissions.</p>
        <EmptyState
          icon={<FileCheck size={28} aria-hidden="true" />}
          title="No pending verifications"
          description="The verification queue will display pending submissions here once candidates submit documents for review."
        />
      </div>
    </div>
  );
}