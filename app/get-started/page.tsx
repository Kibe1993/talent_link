import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { t } from "@/lib/messages";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function GetStartedPage() {
  const viewer = await getOptionalViewer();
  if (viewer?.isAdmin) redirect("/admin");
  const candidateDisabled = viewer?.role === "employer" && !viewer.isAdmin;
  const employerDisabled = viewer?.role === "candidate" && !viewer.isAdmin;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.getStartedTitle")}</h1>
      <p className={shell.lead}>{t("auth.choose")}</p>
      <div className={shell.panel}>
        <div className={shell.options}>
          <div className={candidateDisabled ? shell.disabled : undefined}>
            {candidateDisabled ? (
              <span className={shell.optionCard}>
                {t("nav.joinCandidate")}
                <span className={shell.disabledNote}>You already have an employer account.</span>
              </span>
            ) : (
              <Link className={shell.optionCard} href="/get-started/candidate">{t("nav.joinCandidate")}</Link>
            )}
          </div>
          <div className={employerDisabled ? shell.disabled : undefined}>
            {employerDisabled ? (
              <span className={shell.optionCard}>
                {t("nav.joinEmployer")}
                <span className={shell.disabledNote}>You already have a candidate account.</span>
              </span>
            ) : (
              <Link className={shell.optionCard} href="/get-started/employer">{t("nav.joinEmployer")}</Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
