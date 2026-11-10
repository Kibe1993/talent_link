import { notFound, redirect } from "next/navigation";
import { RegisterForm } from "@/components/RegisterForm";
import shell from "@/components/shell.module.css";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";

export default async function StartAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const accountValue = (await params).account;
  if (!isAccount(accountValue)) {
    notFound();
  }
  const viewer = await getViewer();
  if (!viewer) {
    if (clerkConfigured) {
      redirect(`/?auth=sign-up&account=${accountValue}`);
    }
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>{accountValue === "employer" ? t("nav.joinEmployer") : t("nav.joinCandidate")}</h1>
        <div className={shell.panel}>
          <RegisterForm role={accountValue} />
        </div>
      </div>
    );
  }
  if (viewer.memberships.includes(accountValue)) {
    await marketplace.resolveAccount(viewer.id, accountValue);
    redirect(dashboardPath(accountValue));
  }
  redirect(`/get-started/${accountValue}/continue`);
}
