import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { JobForm } from "@/components/JobForm";
import shell from "@/components/shell.module.css";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function NewJobPage() {
  const viewer = await getOptionalViewer();

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("jobs.newTitle")}</h1>
      <p className={shell.lead}>{t("jobs.newLead")}</p>
      {!viewer ? (
        <p className={shell.panel}>
          <AuthLink mode="sign-up" role="employer" href="/get-started?role=employer" className={shell.textLink}>
            {t("jobs.signIn")}
          </AuthLink>
        </p>
      ) : viewer.role !== "employer" ? (
        <p className={shell.panel}>
          {t("jobs.candidate")}{" "}
          <Link href={viewer.memberships.includes("employer") ? "/sign-in/employer" : "/get-started/employer"}>
            {viewer.memberships.includes("employer") ? t("nav.switchEmployer") : t("auth.activateEmployer")}
          </Link>
        </p>
      ) : (
        <div className={shell.panel}>
          <JobForm />
        </div>
      )}
    </div>
  );
}
