import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { Package } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminPackagesPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Packages</h1>
        <p className={styles.lead}>Manage pricing packages and features. One-time payments only — no recurring billing.</p>
        <EmptyState
          icon={<Package size={28} aria-hidden="true" />}
          title="Package management coming soon"
          description="Create, edit, and deactivate packages here once the Go API admin endpoints are deployed. Changes will appear on the pricing page without code changes."
        />
      </div>
    </div>
  );
}