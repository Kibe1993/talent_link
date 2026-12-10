import { AuthLink } from "@/components/AuthLink";
import { TestimonyForm } from "@/components/TestimonyForm";
import shell from "@/components/shell.module.css";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function TestimonyPage() {
  const viewer = await getOptionalViewer();

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("testimony.title")}</h1>
      <p className={shell.lead}>{t("testimony.lead")}</p>
      {viewer ? (
        <div className={shell.panel}>
          <TestimonyForm />
        </div>
      ) : (
        <p className={shell.panel}>
          <AuthLink mode="sign-in" href="/sign-in" className={shell.textLink}>
            {t("testimony.signIn")}
          </AuthLink>
        </p>
      )}
    </div>
  );
}
