import { SignIn } from "@clerk/nextjs";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default function SignInPage() {
  if (!clerkConfigured) {
    return <p className={styles.notice}>{t("auth.setup")}</p>;
  }
  return (
    <div className={styles.frame}>
      <SignIn />
    </div>
  );
}
