import Link from "next/link";
import shell from "@/components/shell.module.css";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import styles from "@/app/candidate/messages/page.module.css";
import type { MessageJson } from "@/lib/marketplace/api-client";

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

export async function CandidateMessagesPanel() {
  const messages = await fetchMessages();

  return (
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
    </div>
  );
}