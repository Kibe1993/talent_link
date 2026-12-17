import Link from "next/link";
import { Search, Bookmark, Briefcase, Mail, BarChart3, CreditCard, Bell, Settings } from "lucide-react";
import shell from "@/components/shell.module.css";
import { EmployerProfileView } from "@/components/EmployerProfileView";
import { getSupabaseUserId, getOptionalViewer, listJobs, employerDashboardAggregate } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import type { EmployerDetails } from "@/lib/marketplace/types";
import { one } from "@/lib/marketplace/params";

type EmployerViewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function EmployerProfileManagement({
  viewer,
  searchParams,
}: {
  viewer: EmployerViewer;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const supabaseUserId = await getSupabaseUserId();
  const supabaseProfile = supabaseUserId ? await employerProfilesRepository.findByUserId(supabaseUserId) : null;
  const profile = await marketplace.employerProfile(viewer.id);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Company Profile</h1>
      <p className={shell.lead}>Manage your company profile and hiring activity.</p>

      {one(params.saved) === "1" ? (
        <p role="status" className={shell.status}>Company profile saved.</p>
      ) : null}

      <EmployerProfileView
        organization={profile?.organization ?? ""}
        county={profile?.county ?? ""}
        about={profile?.about ?? ""}
        details={(profile?.details as EmployerDetails | null) ?? null}
        userId={viewer.id}
        logoCloudinaryUrl={supabaseProfile?.logo_cloudinary_url ?? null}
      />

      <div className={shell.panel}>
        <h2 className={shell.title}>Manage</h2>
        <nav style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.75rem", marginTop: "1rem" }}>
          <Link href="/profile?modal=search" className={shell.textLink}><Search size={16} aria-hidden="true" /> Find Talent</Link>
          <Link href="/profile?modal=jobs" className={shell.textLink}><Briefcase size={16} aria-hidden="true" /> Job Listings</Link>
          <Link href="/profile?modal=saved" className={shell.textLink}><Bookmark size={16} aria-hidden="true" /> Saved Candidates</Link>
          <Link href="/profile?modal=messages" className={shell.textLink}><Mail size={16} aria-hidden="true" /> Messages</Link>
          <Link href="/profile/analytics" className={shell.textLink}><BarChart3 size={16} aria-hidden="true" /> Analytics</Link>
          <Link href="/profile?modal=payments" className={shell.textLink}><CreditCard size={16} aria-hidden="true" /> Billing</Link>
          <Link href="/profile?modal=notifications" className={shell.textLink}><Bell size={16} aria-hidden="true" /> Notifications</Link>
          <Link href="/profile?modal=settings" className={shell.textLink}><Settings size={16} aria-hidden="true" /> Settings</Link>
        </nav>
      </div>
    </div>
  );
}