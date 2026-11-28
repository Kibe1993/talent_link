import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default async function SignInPage({
  params,
}: {
  params: Promise<{ "sign-in"?: string[] }>;
}) {
  const segments = (await params)["sign-in"] ?? [];
  const first = segments[0] ?? "";
  const account = isAccount(first) ? first : null;
  if (account && (segments.length === 1 || segments[1] === "continue")) {
    redirect(segments[1] === "continue" ? `/auth/${account}/continue` : `/auth/${account}`);
  }

  if (clerkConfigured && segments.length > 0) {
    return (
      <div className={styles.frame}>
        <SignIn />
      </div>
    );
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.signInTitle")}</h1>
      <p className={shell.lead}>{t("auth.choose")}</p>
      <div className={shell.panel}>
        <p>
          <Link href="/auth/candidate">{t("nav.findWork")}</Link>
        </p>
        <p>
          <Link href="/auth/employer">{t("nav.hireTalent")}</Link>
        </p>
      </div>
    </div>
  );
}
