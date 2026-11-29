import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { Tag } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminCategoriesPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Categories</h1>
        <p className={styles.lead}>Manage industries and occupations.</p>
        <EmptyState
          icon={<Tag size={28} aria-hidden="true" />}
          title="Category management coming soon"
          description="Create, edit, and manage industries and occupations here once the Go API admin endpoints are deployed. Changes will appear in onboarding forms without code changes."
        />
      </div>
    </div>
  );
}