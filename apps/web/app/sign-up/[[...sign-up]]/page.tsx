import { redirect } from "next/navigation";
import { SignUp } from "@clerk/nextjs";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default async function SignUpPage() {
  if (!clerkConfigured) {
    return <p className={styles.notice}>{t("auth.setup")}</p>;
  }
  if (await getOptionalViewer()) {
    redirect("/");
  }
  return (
    <div className={styles.frame}>
      <SignUp fallbackRedirectUrl="/" signInFallbackRedirectUrl="/" />
    </div>
  );
}
