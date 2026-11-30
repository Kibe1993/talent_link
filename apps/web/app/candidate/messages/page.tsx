import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { marketplaceSource } from "@/lib/config";
import type { MessageJson } from "@/lib/marketplace/api-client";

export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/candidate/dashboard", label: "Overview", icon: "layout-dashboard" },
  { href: "/candidate/profile", label: "My Profile", icon: "user" },
  { href: "/candidate/documents", label: "CV and Documents", icon: "file-text" },
  { href: "/candidate/videos", label: "Video Introduction", icon: "video" },
  { href: "/candidate/profile", label: "Skills and Experience", icon: "briefcase" },
  { href: "/candidate/profile", label: "Work Preferences", icon: "sliders-horizontal" },
  { href: "/candidate/visibility", label: "Profile Visibility", icon: "eye" },
  { href: "/candidate/verification", label: "Verification", icon: "shield-check" },
  { href: "/candidate/messages", label: "Messages", icon: "mail" },
  { href: "/candidate/notifications", label: "Notifications", icon: "bell" },
  { href: "/account", label: "Settings", icon: "settings" },
  { href: "/account", label: "Logout", icon: "log-out", pinned: true },
];

async function fetchMessages(): Promise<MessageJson[]> {
  if (marketplaceSource() !== "api") {
    return [];
  }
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
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  const messages = await fetchMessages();

  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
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
    </DashboardShell>
  );
}