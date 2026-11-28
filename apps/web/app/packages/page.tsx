import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import shell from "@/components/shell.module.css";
import { beginPayment } from "@/lib/marketplace/actions";
import { one } from "@/lib/marketplace/params";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { planAmounts, planDays, providerMode } from "@/lib/marketplace/payments";
import styles from "./packages.module.css";

export const dynamic = "force-dynamic";

const plans = [
  { id: "free", name: t("packages.freeName") },
  { id: "monthly", name: t("packages.monthlyName") },
  { id: "annual", name: t("packages.annualName") },
] as const;

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const viewer = await getViewer();
  const error = one(params.error);
  const paypalAvailable = providerMode("paypal") !== "disabled";
  const mpesaAvailable = providerMode("mpesa") !== "disabled";

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("packages.title")}</h1>
      <p className={shell.lead}>{t("packages.lead")}</p>
      {viewer?.subscribed ? <p className={shell.status}>{t("packages.active")}</p> : null}
      {one(params.subscribed) === "1" ? <p className={shell.status}>{t("packages.active")}</p> : null}
      {error === "role" || error === "forbidden" ? <p className={shell.panel}>{t("packages.employersOnly")}</p> : null}
      {error === "plan" ? <p className={shell.panel}>{t("packages.planError")}</p> : null}
      {error === "phone" ? <p className={shell.panel}>{t("packages.phoneError")}</p> : null}
      {error === "provider" ? <p className={shell.panel}>{t("packages.providerError")}</p> : null}
      {error === "cancelled" ? <p className={shell.panel}>{t("packages.cancelled")}</p> : null}
      {viewer?.role === "employer" && !paypalAvailable && !mpesaAvailable ? <p role="status" className={shell.note}>{t("packages.providerNotConfigured")}</p> : null}
      {!viewer ? (
        <p className={shell.panel}>
          <AuthLink mode="sign-up" role="employer" href="/get-started?role=employer" className={shell.textLink}>
            {t("packages.needAccount")}
          </AuthLink>
        </p>
      ) : null}
      {viewer && viewer.role !== "employer" ? (
        <p className={shell.panel}>
          {t("packages.employersOnly")}{" "}
          <Link href={viewer.memberships.includes("employer") ? "/sign-in/employer" : "/get-started/employer"}>
            {viewer.memberships.includes("employer") ? t("nav.switchEmployer") : t("nav.joinEmployer")}
          </Link>
        </p>
      ) : null}
      <div className={styles.grid}>
        {plans.map((plan) => (
          <article key={plan.id} className={styles.plan}>
            <h2>{plan.name}</h2>
            <p className={styles.price}>{plan.id === "free" ? t("packages.freePrice") : `Ksh ${planAmounts[plan.id].toLocaleString("en-KE")}`}</p>
            <p>{plan.id === "free" ? t("packages.freeDetail") : `${planDays[plan.id]} days of full profile access for this employer account.`}</p>
            {plan.id === "free" || viewer?.plan === plan.id ? (
              <p className={styles.included}>{plan.id === "free" ? t("packages.included") : t("packages.current")}</p>
            ) : viewer?.role === "employer" ? (
              <div className={styles.pay}>
                <form action={beginPayment}>
                  <input type="hidden" name="plan" value={plan.id} />
                  <input type="hidden" name="provider" value="paypal" />
                  <button type="submit" disabled={!paypalAvailable}>{t("packages.paypal")}</button>
                </form>
                <form action={beginPayment}>
                  <input type="hidden" name="plan" value={plan.id} />
                  <input type="hidden" name="provider" value="mpesa" />
                  <label>
                    {t("packages.phone")}
                    <input name="phone" inputMode="tel" placeholder="0712 000 111" />
                  </label>
                  <button type="submit" disabled={!mpesaAvailable}>{t("packages.mpesa")}</button>
                </form>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      <p className={shell.note}>{t("packages.note")}</p>
    </div>
  );
}
