import { Sidebar } from "@/components/ui/sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { Search } from "lucide-react";
import { adminNavItems } from "../nav";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default function AdminCandidatesPage() {
  return (
    <div className={styles.layout}>
      <Sidebar items={adminNavItems} title="Admin" />
      <div className={styles.main}>
        <h1 className={styles.title}>Candidates</h1>
        <p className={styles.lead}>Search and manage candidate profiles.</p>
        <EmptyState
          icon={<Search size={28} aria-hidden="true" />}
          title="Candidate management coming soon"
          description="The candidate list, document review, verification, and premium management interface will be available once the Go API admin endpoints are deployed."
        />
      </div>
    </div>
  );
}