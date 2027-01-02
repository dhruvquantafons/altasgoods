"use client";

import type { ReactNode } from "react";
import {
  Activity,
  BadgePercent,
  FileText,
  Image as ImageIcon,
  Inbox,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Package,
  RotateCcw,
  Settings,
  ShoppingCart,
  Star,
  Tags,
  UserCog,
  Users,
} from "lucide-react";
import { canSeePath } from "@/lib/api/staff";
import type { Notification } from "@/lib/types";
import { DashboardShell, WorkspaceSwitcher, type NavGroup } from "./dashboard-shell";
import { WORKSPACES } from "./workspaces";

type Counts = Record<string, number | undefined>;

interface AreaShellProps {
  children: ReactNode;
  notifications?: Notification[];
  counts?: Counts;
}

/* ------------------------------ Admin Console -------------------------- */

/** The AltasGoods Control sidebar, showing only what these roles can open (see AREA_ROLES in lib/api/staff.ts). */
export function adminNav(c: Counts = {}, roles: readonly string[] = []): NavGroup[] {
  const groups: NavGroup[] = [
    { items: [{ label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true }] },
    {
      label: "Commerce",
      items: [
        { label: "Orders", href: "/admin/orders", icon: ShoppingCart, badge: c.toAccept },
        { label: "Returns and refunds", href: "/admin/returns", icon: RotateCcw, badge: c.returns },
        { label: "Customers", href: "/admin/customers", icon: Users },
      ],
    },
    {
      label: "Catalog",
      items: [
        { label: "Products", href: "/admin/catalog", icon: Package },
        { label: "Categories", href: "/admin/categories", icon: Layers },
        { label: "Brands", href: "/admin/brands", icon: Tags },
      ],
    },
    {
      label: "Finance",
      items: [{ label: "Payments", href: "/admin/payments", icon: IndianRupee }],
    },
    {
      label: "Growth",
      items: [
        { label: "Coupons and sales", href: "/admin/promotions", icon: BadgePercent },
        { label: "Storefront CMS", href: "/admin/cms", icon: ImageIcon },
        { label: "Pages and content", href: "/admin/content", icon: FileText },
      ],
    },
    {
      label: "Trust",
      items: [{ label: "Reviews", href: "/admin/reviews", icon: Star }],
    },
    {
      label: "System",
      items: [
        { label: "Audit log", href: "/admin/audit", icon: Activity },
        { label: "Settings", href: "/admin/settings", icon: Settings },
        { label: "Staff", href: "/admin/staff", icon: UserCog },
      ],
    },
  ];
  return groups.map((g) => ({ ...g, items: g.items.filter((i) => canSeePath(i.href, roles)) })).filter((g) => g.items.length);
}

export function AdminShell({
  children,
  notifications,
  counts,
  roles = [],
  user = { name: "AltasGoods staff", role: "AltasGoods Control" },
}: AreaShellProps & { roles?: readonly string[]; user?: { name: string; role: string } }) {
  return (
    <DashboardShell
      workspace="admin"
      nav={adminNav(counts, roles)}
      user={user}
      roles={roles}
      notifications={notifications}
      searchPlaceholder="Search orders, customers, AWB"
      searchAction="/admin/orders"
      context={<WorkspaceSwitcher current={WORKSPACES.find((w) => w.key === "admin")!} roles={roles} />}
    >
      {children}
    </DashboardShell>
  );
}

/* ------------------------------- Logistics ----------------------------- */

export function logisticsNav(c: Counts = {}): NavGroup[] {
  return [
    { items: [{ label: "Overview", href: "/logistics", icon: LayoutDashboard, exact: true }] },
    { label: "Shipping", items: [{ label: "Shipments", href: "/logistics/shipments", icon: Package, badge: c.attention }] },
  ];
}

export function LogisticsShell({ children, counts, roles = [], user = { name: "AltasGoods staff", role: "Shipping" } }: AreaShellProps & { roles?: readonly string[]; user?: { name: string; role: string } }) {
  return (
    <DashboardShell
      workspace="logistics"
      nav={logisticsNav(counts)}
      user={user}
      roles={roles}
      searchPlaceholder="Search AWB, order ID or product"
      searchAction="/logistics/shipments"
      context={<WorkspaceSwitcher current={WORKSPACES.find((w) => w.key === "logistics")!} roles={roles} />}
    >
      {children}
    </DashboardShell>
  );
}

/* -------------------------------- Support ------------------------------ */

export function supportNav(c: Counts = {}): NavGroup[] {
  return [
    { items: [{ label: "Overview", href: "/support", icon: LayoutDashboard, exact: true }] },
    {
      label: "Work",
      items: [
        { label: "Ticket inbox", href: "/support/tickets", icon: Inbox, badge: c.open },
        { label: "Customer lookup", href: "/support/customers", icon: Users },
        { label: "Order lookup", href: "/support/orders", icon: ShoppingCart },
      ],
    },
  ];
}

export function SupportShell({ children, notifications, counts, roles = [], user = { name: "Care Desk agent", role: "AltasGoods Care Desk" } }: AreaShellProps & { roles?: readonly string[]; user?: { name: string; role: string } }) {
  return (
    <DashboardShell
      workspace="support"
      nav={supportNav(counts)}
      user={user}
      roles={roles}
      notifications={notifications}
      searchPlaceholder="Search tickets, customers, orders"
      searchAction="/support/tickets"
      context={<WorkspaceSwitcher current={WORKSPACES.find((w) => w.key === "support")!} roles={roles} />}
    >
      {children}
    </DashboardShell>
  );
}
