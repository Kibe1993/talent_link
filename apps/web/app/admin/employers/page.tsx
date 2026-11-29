import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { Building2 } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminEmployersPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Employers</h1>
        <p className={styles.lead}>Manage employer accounts and payment history.</p>
        <EmptyState
          icon={<Building2 size={28} aria-hidden="true" />}
          title="Employer management coming soon"
          description="The employer list, payment history, and account suspend/restore interface will be available once the Go API admin endpoints are deployed."
        />
      </div>
    </div>
  );
}