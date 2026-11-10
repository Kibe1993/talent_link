import { AuthLink } from "@/components/AuthLink";
import { OpenClerkModal } from "@/components/OpenClerkModal";
import { SignInForm } from "@/components/SignInForm";
import shell from "@/components/shell.module.css";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default function SignInPage() {
  if (clerkConfigured) {
    return (
      <div className={shell.page}>
        <OpenClerkModal mode="sign-in" />
        <h1 className={shell.title}>{t("auth.signInTitle")}</h1>
        <p className={shell.lead}>{t("auth.signInLead")}</p>
        <AuthLink mode="sign-in" href="/sign-in" className={styles.button}>
          {t("nav.signIn")}
        </AuthLink>
      </div>
    );
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.signInTitle")}</h1>
      <p className={shell.lead}>{t("auth.signInLead")}</p>
      <div className={shell.panel}>
        <SignInForm />
      </div>
    </div>
  );
}
