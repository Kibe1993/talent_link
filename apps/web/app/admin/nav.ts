import type { SidebarItem } from "@/components/ui/sidebar";

export const adminNavItems: SidebarItem[] = [
  { label: "Dashboard", href: "/admin", icon: "layout-dashboard" },
  { label: "Candidates", href: "/admin/candidates", icon: "users" },
  { label: "Employers", href: "/admin/employers", icon: "building-2" },
  { label: "Verification queue", href: "/admin/verification", icon: "file-check" },
  { label: "Payments", href: "/admin/payments", icon: "credit-card" },
  { label: "Packages", href: "/admin/packages", icon: "package" },
  { label: "Categories", href: "/admin/categories", icon: "tag" },
  { label: "Audit log", href: "/admin/audit-log", icon: "scroll-text" },
];