import { notFound, redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { activateAccount } from "@/lib/marketplace/actions";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";

export default async function ContinueAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const accountValue = (await params).account;
  if (!isAccount(accountValue)) {
    notFound();
  }
  const viewer = await getViewer();
  if (!viewer) {
    redirect(`/get-started/${accountValue}`);
  }
  if (viewer.memberships.includes(accountValue)) {
    await marketplace.resolveAccount(viewer.id, accountValue);
    redirect(dashboardPath(accountValue));
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{accountValue === "employer" ? t("nav.joinEmployer") : t("nav.joinCandidate")}</h1>
      <p className={shell.lead}>{accountValue === "employer" ? t("auth.employerHelp") : t("auth.candidateHelp")}</p>
      <form className={shell.panel} action={activateAccount}>
        <p>{accountValue === "employer" ? t("auth.missingEmployer") : t("auth.missingCandidate")}</p>
        <input type="hidden" name="account" value={accountValue} />
        <button type="submit">{accountValue === "employer" ? t("auth.activateEmployer") : t("auth.activateCandidate")}</button>
      </form>
    </div>
  );
}
