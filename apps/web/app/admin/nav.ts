import { LayoutDashboard, Users, Building2, FileCheck, CreditCard, Package, Tag, ScrollText } from "lucide-react";
import type { SidebarItem } from "@/components/ui/sidebar";

export const adminNavItems: SidebarItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Candidates", href: "/admin/candidates", icon: Users },
  { label: "Employers", href: "/admin/employers", icon: Building2 },
  { label: "Verification queue", href: "/admin/verification", icon: FileCheck },
  { label: "Payments", href: "/admin/payments", icon: CreditCard },
  { label: "Packages", href: "/admin/packages", icon: Package },
  { label: "Categories", href: "/admin/categories", icon: Tag },
  { label: "Audit log", href: "/admin/audit-log", icon: ScrollText },
];