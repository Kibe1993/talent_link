import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { ProfileForm } from "@/components/ProfileForm";
import shell from "@/components/shell.module.css";
import { getViewer, ownProfile } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function GetHiredPage() {
  const viewer = await getViewer();

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("profile.title")}</h1>
      <p className={shell.lead}>{t("profile.lead")}</p>
      {!viewer ? (
        <p className={shell.panel}>
          <AuthLink mode="sign-up" role="candidate" href="/get-started?role=candidate" className={shell.textLink}>
            {t("auth.createAccount")}
          </AuthLink>
        </p>
      ) : viewer.role !== "candidate" ? (
        <p className={shell.panel}>
          {t("profile.employer")}{" "}
          <Link href={viewer.memberships.includes("candidate") ? "/sign-in/candidate" : "/get-started/candidate"}>
            {viewer.memberships.includes("candidate") ? t("nav.switchCandidate") : t("auth.activateCandidate")}
          </Link>
        </p>
      ) : (
        <div className={shell.panel}>
          <ProfileForm profile={await ownProfile(viewer)} name={viewer.name} email={viewer.email} />
        </div>
      )}
    </div>
  );
}
