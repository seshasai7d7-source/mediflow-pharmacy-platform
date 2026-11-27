
import { Link, NavLink } from "react-router-dom";
import {
  Activity,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Package,
  Pill,
  Store,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useAuth } from "../auth/AuthContext";

type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
};

const customerLinks: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Catalogue", to: "/catalogue", icon: Pill },
  { label: "Prescriptions", to: "/prescriptions", icon: FileText },
  { label: "Orders", to: "/orders", icon: Package },
  { label: "Refills", to: "/refills", icon: Activity },
];

const pharmacistLinks: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  {
    label: "Prescriptions",
    to: "/pharmacist/prescriptions",
    icon: ClipboardList,
  },
  { label: "Orders", to: "/pharmacist/orders", icon: Package },
  { label: "Refills", to: "/pharmacist/refills", icon: Activity },
];

const adminLinks: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Overview", to: "/admin/overview", icon: Activity },
  { label: "Users", to: "/admin/users", icon: Users },
  { label: "Stores", to: "/admin/stores", icon: Store },
  { label: "Inventory", to: "/admin/inventory", icon: Package },
  { label: "Refills", to: "/pharmacist/refills", icon: ClipboardList },
];

export default function AppNavigation() {
  const { user, logout } = useAuth();

  if (!user) return null;

  const links =
    user.role === "customer"
      ? customerLinks
      : user.role === "pharmacist"
        ? pharmacistLinks
        : adminLinks;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          to="/dashboard"
          className="flex shrink-0 items-center gap-2.5"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-700 text-white shadow-sm">
            <HeartPulse size={23} />
          </span>
          <span className="text-xl font-bold tracking-tight text-emerald-950">
            MediFlow
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
              {user.full_name}
            </p>
            <p className="text-xs capitalize text-slate-500">
              {user.role}
            </p>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>

      <nav
        aria-label="Main navigation"
        className="border-t border-slate-100"
      >
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
          {links.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/dashboard"}
                className={({ isActive }) =>
                  [
                    "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                    isActive
                      ? "bg-emerald-50 text-emerald-800"
                      : "text-slate-600 hover:bg-slate-50 hover:text-emerald-800",
                  ].join(" ")
                }
              >
                <Icon size={16} />
                {item.label}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
