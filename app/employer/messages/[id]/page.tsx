import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import styles from "./page.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { Card } from "@/components/ui/card";

import type { MessageJson } from "@/lib/marketplace/api-client";

export const dynamic = "force-dynamic";


async function fetchMessage(id: string): Promise<MessageJson | null> {

  try {
    const { serverApiClient } = await import("@/lib/marketplace/api-client");
    const client = await serverApiClient();
    const { data } = await client.get<{ messages: MessageJson[] }>("/v1/messages", { params: { role: "employer" } });
    return data.messages.find((m) => m.id === id) ?? null;
  } catch {
    return null;
  }
}

export default async function EmployerMessageThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const { id } = await params;
  const message = await fetchMessage(id);
  if (!message) {
    notFound();
  }

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.main}>
        <Link href="/employer/messages" className={styles.backLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to messages
        </Link>

        <Card className={styles.messageCard}>
          <div className={styles.messageHeader}>
            <h1 className={styles.messageSubject}>{message!.subject}</h1>
            <div className={styles.messageMeta}>
              <span className={styles.messageFrom}>To: {message!.counterpartName}</span>
              <span className={styles.messageDate}>{message!.createdAt.slice(0, 10)}</span>
            </div>
          </div>
          <div className={styles.messageBody}>
            <p>{message!.body}</p>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}