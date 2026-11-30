import Link from "next/link";
import { redirect } from "next/navigation";
import {
  LayoutDashboard,
  Search,
  Bookmark,
  KeyRound,
  Briefcase,
  CreditCard,
  Building2,
  Bell,
  Settings,
  LogOut,
  BarChart3,
  Mail,

  ArrowUpRight,
} from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { marketplaceSource } from "@/lib/config";
import type { MessageJson } from "@/lib/marketplace/api-client";
import { ComposeFormWrapper } from "./compose-form";

export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/employer/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/employer/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/employer/search", label: "Search Talent", icon: Search },
  { href: "/employer/saved", label: "Saved Candidates", icon: Bookmark },
  { href: "/employer/unlocked", label: "Unlocked Contacts", icon: KeyRound },
  { href: "/employer/messages", label: "Messages", icon: Mail },
  { href: "/jobs", label: "Job Listings", icon: Briefcase },
  { href: "/employer/payments", label: "Payments and Access", icon: CreditCard },
  { href: "/employer/profile", label: "Company Profile", icon: Building2 },
  { href: "/employer/notifications", label: "Notifications", icon: Bell },
  { href: "/account", label: "Settings", icon: Settings },
  { href: "/account", label: "Logout", icon: LogOut, pinned: true },
];

async function fetchMessages(): Promise<MessageJson[]> {
  if (marketplaceSource() !== "api") {
    return [];
  }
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
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  const params = await searchParams;
  const messages = await fetchMessages();
  const composeCandidateId = typeof params.to === "string" ? params.to : undefined;

  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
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
    </DashboardShell>
  );
}
