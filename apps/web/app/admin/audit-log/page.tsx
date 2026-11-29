import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { ScrollText } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminAuditLogPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Audit log</h1>
        <p className={styles.lead}>Immutable record of all administrative actions.</p>
        <EmptyState
          icon={<ScrollText size={28} aria-hidden="true" />}
          title="No audit entries"
          description="Administrative actions will be logged here once the Go API audit endpoints are deployed. The audit log is append-only — records cannot be modified or deleted."
        />
      </div>
    </div>
  );
}