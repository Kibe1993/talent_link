import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import styles from "./payments.module.css";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerPaymentsPage() {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  const payments = await marketplace.paymentsFor(viewer!.id);

  return (
    <DashboardShell items={EMPLOYER_NAV} name={viewer!.name}>
      <div className={shell.page}>
      <h1 className={shell.title}>Payment history</h1>
      <p className={shell.lead}>Review package payments and their current status.</p>
      {payments.length === 0 ? (
        <p className={shell.note}>No payments have been recorded for this account.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Date</th><th>Package</th><th>Provider</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
            <tbody>{payments.map((payment) => <tr key={payment.id}>
              <td>{new Date(payment.createdAt).toLocaleDateString("en-KE")}</td>
              <td>{payment.plan}</td>
              <td>{payment.provider.toUpperCase()}</td>
              <td>KES {payment.amount.toLocaleString("en-KE")}</td>
              <td><span className={styles.status} data-status={payment.status}>{payment.status}</span></td>
              <td><code>{payment.providerRef ?? payment.id}</code></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      <p className={styles.actions}><Link href="/employer/pricing">View packages</Link><Link href="/employer/dashboard">Back to dashboard</Link></p>
      </div>
    </DashboardShell>
  );
}
