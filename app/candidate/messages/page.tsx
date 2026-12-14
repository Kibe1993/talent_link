import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

import type { MessageJson } from "@/lib/marketplace/api-client";

export const dynamic = "force-dynamic";

async function fetchMessages(): Promise<MessageJson[]> {

  try {
    const { serverApiClient } = await import("@/lib/marketplace/api-client");
    const client = await serverApiClient();
    const { data } = await client.get<{ messages: MessageJson[] }>("/v1/messages", { params: { role: "candidate" } });
    return data.messages;
  } catch {
    return [];
  }
}

export default async function CandidateMessagesPage() {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const messages = await fetchMessages();

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Messages</h1>
          <p className={shell.lead}>
            Messages from employers who have unlocked your contact.
          </p>
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Inbox</h2>
          {messages.length > 0 ? (
            <ul className={styles.messageList}>
              {messages.map((msg) => (
                <li key={msg.id} className={msg.read ? styles.messageItem : styles.messageItemUnread}>
                  <Link href={`/candidate/messages/${msg.id}`} className={styles.messageLink}>
                    <div className={styles.messageHeader}>
                      <span className={styles.messageFrom}>{msg.counterpartName}</span>
                      {!msg.read ? <span className={styles.unreadBadge}>New</span> : null}
                      <span className={styles.messageDate}>{msg.createdAt.slice(0, 10)}</span>
                    </div>
                    <span className={styles.messageSubject}>{msg.subject}</span>
                    <span className={styles.messagePreview}>{msg.body.slice(0, 100)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Card className={styles.emptyCard}>
              <EmptyState
                title="No messages yet"
                description="When an employer unlocks your contact and sends you a message, it will appear here."
              />
            </Card>
          )}
        </section>

        <div className={styles.backLink}>
          <Link href="/candidate/dashboard">
            <ArrowUpRight size={16} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}