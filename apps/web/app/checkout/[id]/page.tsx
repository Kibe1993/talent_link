import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { completeSandbox } from "@/lib/marketplace/actions";
import { one } from "@/lib/marketplace/params";
import { getViewer } from "@/lib/marketplace/queries";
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
  const viewer = await getViewer();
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
    <div className={shell.page}>
      <h1 className={shell.title}>{t("checkout.title")}</h1>
      <p className={shell.lead}>
        {payment.provider === "paypal" ? t("checkout.paypal") : t("checkout.mpesa")} · Ksh {payment.amount.toLocaleString("en-KE")} · {payment.plan}
      </p>
      {one(query.error) === "1" ? <p className={shell.panel}>{t("checkout.failed")}</p> : null}
      {payment.status === "paid" ? (
        <p className={shell.status}>{t("checkout.paid")}</p>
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
      {payment.status === "paid" ? <Link href="/hire">{t("account.hire")}</Link> : null}
    </div>
  );
}
