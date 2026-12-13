import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { PackageCard } from "@/components/ui/package-card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { beginPayment } from "@/lib/marketplace/actions";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { listPackageGroups } from "@/lib/marketplace/packages";
import { providerMode } from "@/lib/marketplace/payments";
import { t } from "@/lib/messages";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const ONE_TIME_MESSAGE = "One-time payment. No automatic recurring fees.";

export default async function CandidatePricingPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) redirect(accessRedirect("candidate", access.reason));
  const groups = await listPackageGroups();
  const paypalAvailable = providerMode("paypal") !== "disabled";
  const mpesaAvailable = providerMode("mpesa") !== "disabled";
  const paymentsAvailable = paypalAvailable || mpesaAvailable;

  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate" };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.page}>
        <h1 className={shell.title}>Application packages</h1>
        <p className={shell.lead}>
          Choose a one-time package to unlock direct job applications and employer messaging. No automatic recurring fees.
        </p>
        {groups.map((group) => {
          const isEmployerAccess = group.packageType === "employer-access";
          const hasPackages = group.packages.length > 0;
          if (!isEmployerAccess) return null;
          return (
            <section key={group.packageType} className={styles.section}>
              <h2 className={styles.sectionTitle}>Application Access</h2>
              <p className={styles.sectionLead}>
                Unlock the ability to apply for jobs and message employers directly with a one-time package purchase.
              </p>
              {hasPackages ? (
                <div className={styles.grid}>
                  {group.packages.map((pkg, index) => {
                    const planId = pkg.id.replace("employer-", "");
                    const showCheckout = paymentsAvailable;
                    const footer = showCheckout ? (
                      <div className={styles.checkout}>
                        <form action={beginPayment} className={styles.payForm}>
                          <input type="hidden" name="plan" value={planId} />
                          <input type="hidden" name="provider" value="paypal" />
                          <button type="submit" className={styles.payButton} disabled={!paypalAvailable}>
                            {t("packages.paypal")}
                          </button>
                        </form>
                        <form action={beginPayment} className={styles.payForm}>
                          <input type="hidden" name="plan" value={planId} />
                          <input type="hidden" name="provider" value="mpesa" />
                          <label className={styles.payLabel}>
                            {t("packages.phone")}
                            <input name="phone" inputMode="tel" placeholder="0712 000 111" className={styles.payInput} />
                          </label>
                          <button type="submit" className={styles.payButton} disabled={!mpesaAvailable}>
                            {t("packages.mpesa")}
                          </button>
                        </form>
                      </div>
                    ) : undefined;
                    return (
                      <PackageCard
                        key={pkg.id}
                        pkg={pkg}
                        oneTimeMessage={ONE_TIME_MESSAGE}
                        footer={footer}
                        current={viewer?.plan === planId}
                        visualTier={index === 0 ? "bronze" : index === 1 ? "silver" : index === 2 ? "gold" : undefined}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className={styles.empty}>
                  <EmptyState
                    title="No packages configured"
                    description="Package pricing has not been configured yet. Please check back later or contact support."
                  />
                </div>
              )}
              {hasPackages && !paymentsAvailable ? (
                <p className={styles.note}>
                  Payment providers are not currently configured. Please contact support to complete your purchase.
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
    </DashboardLayout>
  );
}