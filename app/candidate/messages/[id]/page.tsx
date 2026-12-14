import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import styles from "./page.module.css";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { markMessageAsRead } from "@/lib/marketplace/actions";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

import type { MessageJson } from "@/lib/marketplace/api-client";

export const dynamic = "force-dynamic";

async function fetchMessage(id: string): Promise<MessageJson | null> {

  try {
    const { serverApiClient } = await import("@/lib/marketplace/api-client");
    const client = await serverApiClient();
    const { data } = await client.get<{ messages: MessageJson[] }>("/v1/messages", { params: { role: "candidate" } });
    return data.messages.find((m) => m.id === id) ?? null;
  } catch {
    return null;
  }
}

export default async function CandidateMessageViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const { id } = await params;
  const message = await fetchMessage(id);
  if (!message) {
    notFound();
  }

  if (!message!.read) {
    await markMessageAsRead(id);
  }

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.main}>
        <Link href="/candidate/messages" className={styles.backLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to messages
        </Link>

        <Card className={styles.messageCard}>
          <div className={styles.messageHeader}>
            <h1 className={styles.messageSubject}>{message!.subject}</h1>
            <div className={styles.messageMeta}>
              <span className={styles.messageFrom}>From: {message!.counterpartName}</span>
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