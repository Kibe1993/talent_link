import Link from "next/link";
import { TestimonyForm } from "@/components/TestimonyForm";
import shell from "@/components/shell.module.css";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function TestimonyPage() {
  const viewer = await getViewer();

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
          <Link href="/sign-in">{t("testimony.signIn")}</Link>
        </p>
      )}
    </div>
  );
}
