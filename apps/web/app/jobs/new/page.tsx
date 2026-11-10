import Link from "next/link";
import { JobForm } from "@/components/JobForm";
import shell from "@/components/shell.module.css";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function NewJobPage() {
  const viewer = await getViewer();

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("jobs.newTitle")}</h1>
      <p className={shell.lead}>{t("jobs.newLead")}</p>
      {!viewer ? (
        <p className={shell.panel}>
          <Link href="/get-started?role=employer">{t("jobs.signIn")}</Link>
        </p>
      ) : viewer.role !== "employer" ? (
        <p className={shell.panel}>{t("jobs.candidate")}</p>
      ) : (
        <div className={shell.panel}>
          <JobForm />
        </div>
      )}
    </div>
  );
}
