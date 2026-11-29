import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { CreditCard } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminPaymentsPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Payments</h1>
        <p className={styles.lead}>All platform payments and reconciliation.</p>
        <EmptyState
          icon={<CreditCard size={28} aria-hidden="true" />}
          title="No payments recorded"
          description="Platform payments will be listed here once the Go API payment endpoints are deployed and transactions are processed."
        />
      </div>
    </div>
  );
}