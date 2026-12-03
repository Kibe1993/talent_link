import type { DashboardNavItem } from "@/components/shared/DashboardShell";

export const EMPLOYER_NAV: DashboardNavItem[] = [
  { href: "/employer/dashboard", label: "Overview", icon: "layout-dashboard" },
  { href: "/employer/dashboard/analytics", label: "Analytics", icon: "bar-chart-3" },
  { href: "/employer/search", label: "Search Talent", icon: "search" },
  { href: "/employer/saved", label: "Saved Candidates", icon: "bookmark" },
  { href: "/employer/unlocked", label: "Unlocked Contacts", icon: "key-round" },
  { href: "/employer/messages", label: "Messages", icon: "mail" },
  { href: "/employer/jobs", label: "Job Listings", icon: "briefcase" },
  { href: "/employer/payments", label: "Payments and Access", icon: "credit-card" },
  { href: "/employer/profile", label: "Company Profile", icon: "building-2" },
  { href: "/employer/notifications", label: "Notifications", icon: "bell" },
  { href: "/account", label: "Settings", icon: "settings" },
  { href: "/account", label: "Logout", icon: "log-out", pinned: true },
];

export const CANDIDATE_NAV: DashboardNavItem[] = [
  { href: "/candidate/dashboard", label: "Overview", icon: "layout-dashboard" },
  { href: "/candidate/profile", label: "My Profile", icon: "user" },
  { href: "/candidate/jobs", label: "Browse Jobs", icon: "briefcase" },
  { href: "/candidate/pricing", label: "Packages", icon: "credit-card" },
  { href: "/candidate/documents", label: "CV and Documents", icon: "file-text" },
  { href: "/candidate/videos", label: "Video Introduction", icon: "video" },
  { href: "/candidate/visibility", label: "Profile Visibility", icon: "eye" },
  { href: "/candidate/verification", label: "Verification", icon: "shield-check" },
  { href: "/candidate/messages", label: "Messages", icon: "mail" },
  { href: "/candidate/notifications", label: "Notifications", icon: "bell" },
  { href: "/account", label: "Settings", icon: "settings" },
  { href: "/account", label: "Logout", icon: "log-out", pinned: true },
];