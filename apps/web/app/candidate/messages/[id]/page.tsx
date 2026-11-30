import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  LayoutDashboard,
  User,
  FileText,
  Video,
  Briefcase,
  SlidersHorizontal,
  Eye,
  ShieldCheck,
  Bell,
  Settings,
  LogOut,
  Mail,
  ArrowLeft,
} from "lucide-react";

import styles from "./page.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";
import { markMessageAsRead } from "@/lib/marketplace/actions";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { Card } from "@/components/ui/card";
import { marketplaceSource } from "@/lib/config";
import type { MessageJson } from "@/lib/marketplace/api-client";

export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/candidate/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/candidate/profile", label: "My Profile", icon: User },
  { href: "/candidate/documents", label: "CV and Documents", icon: FileText },
  { href: "/candidate/videos", label: "Video Introduction", icon: Video },
  { href: "/candidate/profile", label: "Skills and Experience", icon: Briefcase },
  { href: "/candidate/profile", label: "Work Preferences", icon: SlidersHorizontal },
  { href: "/candidate/visibility", label: "Profile Visibility", icon: Eye },
  { href: "/candidate/verification", label: "Verification", icon: ShieldCheck },
  { href: "/candidate/messages", label: "Messages", icon: Mail },
  { href: "/candidate/notifications", label: "Notifications", icon: Bell },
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
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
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