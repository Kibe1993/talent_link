import { RegisterForm } from "@/components/RegisterForm";
import shell from "@/components/shell.module.css";
import { one } from "@/lib/marketplace/params";
import { t } from "@/lib/messages";

export default async function GetStartedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("auth.getStartedTitle")}</h1>
      <p className={shell.lead}>{t("auth.getStartedLead")}</p>
      <div className={shell.panel}>
        <RegisterForm role={one(params.role)} />
      </div>
    </div>
  );
}
