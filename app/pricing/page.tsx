import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { Check } from "lucide-react";
import { PackageCard } from "@/components/ui/package-card";
import { EmptyState } from "@/components/ui/empty-state";
import { listPackageGroups } from "@/lib/marketplace/packages";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { providerMode } from "@/lib/marketplace/payments";
import { beginPayment } from "@/lib/marketplace/actions";
import { one } from "@/lib/marketplace/params";
import { t } from "@/lib/messages";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const ONE_TIME_MESSAGE = "One-time payment. No automatic recurring fees.";

const sectionLabels: Record<string, { title: string; lead: string }> = {
  "employer-access": {
    title: "Employer Access Packages",
    lead: "Unlock candidate contact details and full profiles with a one-time package purchase.",
  },
  "candidate-screening": {
    title: "Candidate Screening & Verification",
    lead: "Candidate-paid screening services for Silver and Gold verification status.",
  },
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const groups = await listPackageGroups();
  const viewer = await getOptionalViewer();
  const paypalAvailable = providerMode("paypal") !== "disabled";
  const mpesaAvailable = providerMode("mpesa") !== "disabled";
  const paymentsAvailable = paypalAvailable || mpesaAvailable;
  const isEmployer = viewer?.role === "employer";
  const error = one(params.error);
  const subscribed = one(params.subscribed);

  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>Pricing</p>
      <h1 className={styles.title}>Choose your access package</h1>
      <p className={styles.lead}>
        Talent Link uses a one-time payment model. No automatic recurring fees, no subscription auto-renewal.
      </p>

      {subscribed === "1" ? <p className={styles.success}>{t("packages.active")}</p> : null}
      {error === "plan" ? <p className={styles.error}>{t("packages.planError")}</p> : null}
      {error === "phone" ? <p className={styles.error}>{t("packages.phoneError")}</p> : null}
      {error === "provider" ? <p className={styles.error}>{t("packages.providerError")}</p> : null}
      {error === "cancelled" ? <p className={styles.error}>{t("packages.cancelled")}</p> : null}
      {error === "role" || error === "forbidden" ? <p className={styles.error}>{t("packages.employersOnly")}</p> : null}

      {groups.map((group) => {
        const labels = sectionLabels[group.packageType];
        const hasPackages = group.packages.length > 0;
        return (
          <section key={group.packageType} className={styles.section}>
            <h2 className={styles.sectionTitle}>{labels.title}</h2>
            <p className={styles.sectionLead}>{labels.lead}</p>
            {hasPackages ? (
              <div className={styles.grid}>
                {group.packages.map((pkg, index) => {
                  const planId = pkg.id.replace("employer-", "");
                  const showCheckout = group.packageType === "employer-access" && isEmployer && paymentsAvailable;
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
            {group.packageType === "employer-access" && hasPackages && !viewer ? (
              <div className={styles.signInPrompt}>
                <AuthLink mode="sign-up" role="employer" href="/get-started?role=employer" className={styles.authLink}>
                  Sign up as employer
                </AuthLink>
                <span className={styles.promptText}>to purchase access packages</span>
              </div>
            ) : null}
            {group.packageType === "employer-access" && hasPackages && isEmployer && !paymentsAvailable ? (
              <p className={styles.unavailable}>
                Payment providers are not currently configured. Please contact support to complete your purchase.
              </p>
            ) : null}
          </section>
        );
      })}

      <section className={styles.whyPanel}>
        <div className={styles.whyCopy}>
          <p className={styles.eyebrow}>Why choose Talent Link?</p>
          <h2>Connections that move work forward.</h2>
          <ul>
            <li><Check size={17} aria-hidden="true" /> Reach skilled people across Kenya</li>
            <li><Check size={17} aria-hidden="true" /> Clear, one-time access packages</li>
            <li><Check size={17} aria-hidden="true" /> A trusted way to make the right connection</li>
          </ul>
        </div>
      </section>

      <section className={styles.noteSection}>
        <h2 className={styles.sectionTitle}>Important notes</h2>
        <ul className={styles.notes}>
          <li>All payments are one-time charges. Access expires when the package duration ends — you are never auto-charged.</li>
          <li>Employer access packages and candidate screening payments are separate. Purchasing one does not grant the other.</li>
          <li>Package prices and features are configurable by administrators and may change.</li>
        </ul>
        <div className={styles.links}>
          <Link href="/faq" className={styles.link}>Read the FAQ</Link>
          <Link href="/contact" className={styles.link}>Contact support</Link>
        </div>
      </section>
    </div>
  );
}
