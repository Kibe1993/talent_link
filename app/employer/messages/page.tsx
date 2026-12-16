import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

import type { MessageJson } from "@/lib/marketplace/api-client";
import { ComposeFormWrapper } from "./compose-form";

export const dynamic = "force-dynamic";


async function fetchMessages(): Promise<MessageJson[]> {

  try {
    const { serverApiClient } = await import("@/lib/marketplace/api-client");
    const client = await serverApiClient();
    const { data } = await client.get<{ messages: MessageJson[] }>("/v1/messages", { params: { role: "employer" } });
    return data.messages;
  } catch {
    return [];
  }
}

export default async function EmployerMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const params = await searchParams;
  const messages = await fetchMessages();
  const composeCandidateId = typeof params.to === "string" ? params.to : undefined;

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Messages</h1>
          <p className={shell.lead}>
            Communicate with candidates whose contacts you have unlocked.
          </p>
        </div>

        {composeCandidateId ? (
          <Card className={styles.composeCard}>
            <h2 className={styles.sectionTitle}>New message</h2>
            <ComposeFormWrapper candidateId={composeCandidateId} />
          </Card>
        ) : null}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Inbox</h2>
          {messages.length > 0 ? (
            <ul className={styles.messageList}>
              {messages.map((msg) => (
                <li key={msg.id} className={msg.read ? styles.messageItem : styles.messageItemUnread}>
                  <Link href={`/employer/messages/${msg.id}`} className={styles.messageLink}>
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
                description="Unlock a candidate's contact to start sending messages."
                action={{ label: "Search talent", href: "/employer/search" }}
              />
            </Card>
          )}
        </section>

        <div className={styles.backLink}>
          <Link href="/employer/dashboard">
            <ArrowUpRight size={16} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}
