import Link from "next/link";
import shell from "@/components/shell.module.css";
import { t } from "@/lib/messages";

export default function GetStartedPage() {
  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.getStartedTitle")}</h1>
      <p className={shell.lead}>{t("auth.choose")}</p>
      <div className={shell.panel}>
        <p>
          <Link href="/get-started/candidate">{t("nav.joinCandidate")}</Link>
        </p>
        <p>
          <Link href="/get-started/employer">{t("nav.joinEmployer")}</Link>
        </p>
      </div>
    </div>
  );
}
