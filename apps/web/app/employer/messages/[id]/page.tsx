import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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
  ArrowLeft,
} from "lucide-react";

import styles from "./page.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { Card } from "@/components/ui/card";
import { marketplaceSource } from "@/lib/config";
import type { MessageJson } from "@/lib/marketplace/api-client";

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

async function fetchMessage(id: string): Promise<MessageJson | null> {
  if (marketplaceSource() !== "api") {
    return null;
  }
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
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  const { id } = await params;
  const message = await fetchMessage(id);
  if (!message) {
    notFound();
  }

  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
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
    </DashboardShell>
  );
}