import type { IconId } from "@/lib/nav-icons";

export type DashboardRole = "candidate" | "employer" | "admin";

export type VerificationStatus = "pending" | "approved" | "rejected";

export type DashboardNavItem = {
  href: string;
  label: string;
  icon: IconId;
  pinned?: boolean;
  exactMatch?: boolean;
};

export interface NavigationGroup {
  label: string;
  items: DashboardNavItem[];
  order: number;
}

export interface DashboardUser {
  name: string;
  role: DashboardRole;
  avatarUrl?: string;
  verificationStatus?: VerificationStatus;
}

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
export const CANDIDATE_NAV_GROUPS: NavigationGroup[] = [
  {
    label: "Workspace",
    order: 0,
    items: [
      { href: "/candidate/dashboard", label: "Overview", icon: "layout-dashboard", exactMatch: true },
      { href: "/candidate/profile", label: "My Profile", icon: "user" },
      { href: "/candidate/jobs", label: "Applications", icon: "briefcase" },
      { href: "/candidate/messages", label: "Messages", icon: "mail" },
    ],
  },
  {
    label: "Account",
    order: 1,
    items: [
      { href: "/candidate/documents", label: "Documents", icon: "file-text" },
      { href: "/candidate/videos", label: "Video Introduction", icon: "video" },
      { href: "/candidate/visibility", label: "Profile Visibility", icon: "eye" },
      { href: "/candidate/verification", label: "Verification", icon: "shield-check" },
      { href: "/candidate/pricing", label: "Packages", icon: "credit-card" },
      { href: "/candidate/notifications", label: "Notifications", icon: "bell" },
    ],
  },
];

export const EMPLOYER_NAV_GROUPS: NavigationGroup[] = [
  {
    label: "Workspace",
    order: 0,
    items: [
      { href: "/employer/dashboard", label: "Overview", icon: "layout-dashboard", exactMatch: true },
      { href: "/employer/search", label: "Find Talent", icon: "search" },
      { href: "/employer/jobs", label: "My Job Listings", icon: "briefcase" },
      { href: "/employer/saved", label: "Saved Candidates", icon: "bookmark" },
      { href: "/employer/unlocked", label: "Unlocked Contacts", icon: "key-round" },
      { href: "/employer/messages", label: "Messages", icon: "mail" },
      { href: "/employer/dashboard/analytics", label: "Analytics", icon: "bar-chart-3" },
    ],
  },
  {
    label: "Account",
    order: 1,
    items: [
      { href: "/employer/profile", label: "Company Profile", icon: "building-2" },
      { href: "/employer/payments", label: "Billing and Subscription", icon: "credit-card" },
      { href: "/employer/pricing", label: "Pricing", icon: "package" },
      { href: "/employer/notifications", label: "Notifications", icon: "bell" },
    ],
  },
];

export const ADMIN_NAV_GROUPS: NavigationGroup[] = [
  {
    label: "Administration",
    order: 0,
    items: [
      { href: "/admin", label: "Overview", icon: "layout-dashboard", exactMatch: true },
      { href: "/admin/candidates", label: "Candidates", icon: "users" },
      { href: "/admin/employers", label: "Employers", icon: "building-2" },
      { href: "/admin/verification", label: "Employer Verifications", icon: "file-check" },
      { href: "/admin/payments", label: "Payments", icon: "credit-card" },
      { href: "/admin/packages", label: "Packages", icon: "package" },
      { href: "/admin/categories", label: "Categories", icon: "tag" },
    ],
  },
  {
    label: "Management",
    order: 1,
    items: [
      { href: "/admin/audit-log", label: "Audit Logs", icon: "scroll-text" },
    ],
  },
];