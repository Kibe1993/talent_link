import Link from "next/link";
import shell from "@/components/shell.module.css";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import styles from "@/app/employer/payments/payments.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function EmployerPaymentsPanel({ viewer }: { viewer: Viewer }) {
  const payments = await marketplace.paymentsFor(viewer.id);

  return (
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
      <p className={styles.actions}><Link href="/employer/pricing">View packages</Link></p>
    </div>
  );
}