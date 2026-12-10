import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { CheckCircle2 } from "lucide-react";
import { completeSandbox } from "@/lib/marketplace/actions";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";
import styles from "../checkout.module.css";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in/employer");
  }
  const payment = await marketplace.payment(id);
  if (!payment || payment.userId !== viewer.id) {
    notFound();
  }
  const sandbox = process.env.NODE_ENV !== "production" && (!payment.providerRef || payment.providerRef.startsWith("sandbox-"));
  const paymentUnavailable = process.env.NODE_ENV === "production" && !payment.providerRef && payment.status === "pending";

  return (
    <div className={`${shell.page} ${styles.page}`}>
      <h1 className={shell.title}>{payment.status === "paid" ? "Payment complete" : t("checkout.title")}</h1>
      <p className={shell.lead}>
        {payment.provider === "paypal" ? t("checkout.paypal") : t("checkout.mpesa")} · Ksh {payment.amount.toLocaleString("en-KE")} · {payment.plan}
      </p>
      {one(query.error) === "1" ? <p className={shell.panel}>{t("checkout.failed")}</p> : null}
      {payment.status === "paid" ? (
        <section className={styles.success} role="status">
          <span className={styles.successIcon}><CheckCircle2 size={42} aria-hidden="true" /></span>
          <h2>{t("checkout.paid")}</h2>
          <p>Your payment has been received. Your employer access is ready.</p>
          <div className={styles.successActions}>
            <Link href="/hire" className={styles.primaryAction}>{t("account.hire")}</Link>
            <Link href="/employer/dashboard" className={styles.secondaryAction}>Go to dashboard</Link>
          </div>
        </section>
      ) : sandbox ? (
        <div className={shell.panel}>
          <p>{t("checkout.sandbox")}</p>
          <form action={completeSandbox}>
            <input type="hidden" name="paymentId" value={payment.id} />
            <button className={styles.confirm} type="submit">
              {payment.provider === "paypal" ? t("checkout.confirmPaypal") : t("checkout.confirmMpesa")}
            </button>
          </form>
        </div>
      ) : paymentUnavailable ? (
        <p role="status">{t("checkout.unavailable")}</p>
      ) : (
        <div className={shell.panel}>
          <p>{payment.provider === "mpesa" ? t("checkout.waitingMpesa") : t("checkout.waitingPaypal")}</p>
          <Link href={`/checkout/${payment.id}`}>{t("checkout.refresh")}</Link>
        </div>
      )}
    </div>
  );
}
