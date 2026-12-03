import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import styles from "./page.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { markMessageAsRead } from "@/lib/marketplace/actions";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { Card } from "@/components/ui/card";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";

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
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  const { id } = await params;
  const message = await fetchMessage(id);
  if (!message) {
    notFound();
  }

  if (!message!.read) {
    await markMessageAsRead(id);
  }

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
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
    </DashboardShell>
  );
}