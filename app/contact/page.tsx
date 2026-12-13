import { ContactForm } from "@/components/ContactForm";
import shell from "@/components/shell.module.css";
import { one } from "@/lib/marketplace/params";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("contact.title")}</h1>
      <p className={shell.lead}>{t("contact.lead")}</p>
      {one(params.sent) === "1" ? <p className={shell.status}>{t("contact.sent")}</p> : null}
      <div className={shell.panel}>
        <ContactForm />
      </div>
    </div>
  );
}
