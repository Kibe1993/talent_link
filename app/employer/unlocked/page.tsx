import Link from "next/link";
import { redirect } from "next/navigation";
import { Phone, Mail } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { unlockedContactsRepository } from "@/lib/server/repositories/unlocked-contacts.repository";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

export default async function EmployerUnlockedPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const supabaseUserId = await getSupabaseUserId();
  const employerProfile = supabaseUserId ? await employerProfilesRepository.findByUserId(supabaseUserId) : null;
  const unlocked = employerProfile ? await unlockedContactsRepository.listForEmployer(employerProfile.id) : [];

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <h1 className={shell.title}>Unlocked contacts</h1>
        <p className={shell.lead}>
          Candidates whose contact details you have unlocked through your access package.
        </p>
        {unlocked.length === 0 ? (
          <EmptyState
            title="No unlocked contacts yet"
            description="Purchase an access package and unlock candidate contacts to see them here."
            action={{ label: "View pricing", href: "/employer/pricing" }}
          />
        ) : (
          <ul className={styles.list}>
            {unlocked.map((contact) => (
              <li key={contact.id} className={styles.row}>
                <div className={styles.info}>
                  <span className={styles.name}>{contact.name}</span>
                  {contact.headline ? <span className={styles.headline}>{contact.headline}</span> : null}
                  <div className={styles.contacts}>
                    {contact.phone ? (
                      <span className={styles.contact}>
                        <Phone size={14} aria-hidden="true" />
                        <a href={`tel:${contact.phone}`}>{contact.phone}</a>
                      </span>
                    ) : null}
                    {contact.email ? (
                      <span className={styles.contact}>
                        <Mail size={14} aria-hidden="true" />
                        <a href={`mailto:${contact.email}`}>{contact.email}</a>
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className={styles.meta}>
                  <span className={styles.unlockedAt}>
                    Unlocked {new Date(contact.unlocked_at).toISOString().slice(0, 10)}
                  </span>
                  <Link href={`/employer/candidates/${contact.candidate_id}`} className={styles.profileLink}>
                    View profile
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}