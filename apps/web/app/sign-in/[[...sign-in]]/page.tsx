import { SignIn } from "@clerk/nextjs";
import { SignInForm } from "@/components/SignInForm";
import shell from "@/components/shell.module.css";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default function SignInPage() {
  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.signInTitle")}</h1>
      <p className={shell.lead}>{t("auth.signInLead")}</p>
      <div className={shell.panel}>
        <SignInForm />
      </div>
      {clerkConfigured ? (
        <div className={styles.frame}>
          <p className={shell.note}>{t("auth.staff")}</p>
          <SignIn />
        </div>
      ) : null}
    </div>
  );
}
