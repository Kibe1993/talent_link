import { AuthLink } from "@/components/AuthLink";
import { OpenClerkModal } from "@/components/OpenClerkModal";
import { RegisterForm } from "@/components/RegisterForm";
import shell from "@/components/shell.module.css";
import { clerkConfigured } from "@/lib/config";
import { one } from "@/lib/marketplace/params";
import { t } from "@/lib/messages";
import styles from "../auth.module.css";

export default async function GetStartedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const role = one(params.role) === "employer" ? "employer" : "candidate";

  if (clerkConfigured) {
    return (
      <div className={shell.page}>
        <OpenClerkModal mode="sign-up" role={role} />
        <h1 className={shell.title}>{t("auth.getStartedTitle")}</h1>
        <p className={shell.lead}>{t("auth.getStartedLead")}</p>
        <AuthLink mode="sign-up" role={role} href={`/get-started?role=${role}`} className={styles.button}>
          {t("nav.getStarted")}
        </AuthLink>
      </div>
    );
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.getStartedTitle")}</h1>
      <p className={shell.lead}>{t("auth.getStartedLead")}</p>
      <div className={shell.panel}>
        <RegisterForm role={role} />
      </div>
    </div>
  );
}
