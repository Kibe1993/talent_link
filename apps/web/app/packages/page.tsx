import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import shell from "@/components/shell.module.css";
import { beginPayment } from "@/lib/marketplace/actions";
import { one } from "@/lib/marketplace/params";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import styles from "./packages.module.css";

export const dynamic = "force-dynamic";

const plans = [
  { id: "free", name: t("packages.freeName"), price: t("packages.freePrice"), detail: t("packages.freeDetail") },
  { id: "monthly", name: t("packages.monthlyName"), price: t("packages.monthlyPrice"), detail: t("packages.monthlyDetail") },
  { id: "annual", name: t("packages.annualName"), price: t("packages.annualPrice"), detail: t("packages.annualDetail") },
] as const;

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const viewer = await getViewer();
  const error = one(params.error);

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
            <p className={styles.price}>{plan.price}</p>
            <p>{plan.detail}</p>
            {plan.id === "free" || viewer?.plan === plan.id ? (
              <p className={styles.included}>{plan.id === "free" ? t("packages.included") : t("packages.current")}</p>
            ) : viewer?.role === "employer" ? (
              <div className={styles.pay}>
                <form action={beginPayment}>
                  <input type="hidden" name="plan" value={plan.id} />
                  <input type="hidden" name="provider" value="paypal" />
                  <button type="submit">{t("packages.paypal")}</button>
                </form>
                <form action={beginPayment}>
                  <input type="hidden" name="plan" value={plan.id} />
                  <input type="hidden" name="provider" value="mpesa" />
                  <label>
                    {t("packages.phone")}
                    <input name="phone" inputMode="tel" placeholder="0712 000 111" />
                  </label>
                  <button type="submit">{t("packages.mpesa")}</button>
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
