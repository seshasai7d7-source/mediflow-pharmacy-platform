
import { Link } from "react-router-dom";
import {
  ClipboardList,
  FileText,
  Package,
  ShieldCheck,
  Users,
  Activity,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import AppNavigation from "../components/AppNavigation";

export default function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  const isCustomer = user.role === "customer";
  const isPharmacist = user.role === "pharmacist";

  const roleTitle = isCustomer
    ? "Customer Dashboard"
    : isPharmacist
      ? "Pharmacist Dashboard"
      : "Administrator Dashboard";

  const description = isCustomer
    ? "Manage your prescriptions and medicine refills in one place."
    : isPharmacist
      ? "Review prescriptions, refill requests, and customer orders."
      : "Monitor and manage the MediFlow pharmacy platform.";

  const dashboardItems = isCustomer
    ? [
        {
          title: "My Prescriptions",
          description: "Upload and track prescription reviews.",
          icon: FileText,
          link: "/prescriptions",
        },
        {
          title: "My Orders",
          description: "View your medicine orders and their status.",
          icon: Package,
          link: "/orders",
        },
        {
          title: "Medicine Catalogue",
          description:
            "Search medicines and check availability at active stores.",
          icon: Package,
          link: "/catalogue",
        },
        {
          title: "Refill Management",
          description:
            "Create refill plans, track their approval, and request medicine refills.",
          icon: Activity,
          link: "/refills",
        },
      ]
    : isPharmacist
      ? [
          {
            title: "Prescription Queue",
            description: "Review prescriptions submitted by customers.",
            icon: ClipboardList,
            link: "/pharmacist/prescriptions",
          },
          {
            title: "Order Management",
            description: "Review and manage pharmacy orders.",
            icon: Package,
            link: "/pharmacist/orders",
          },
          {
            title: "Refill Review",
            description:
              "Review refill plans and approve or reject refill requests.",
            icon: Activity,
            link: "/pharmacist/refills",
          },
        ]
      : [
          {
            title: "User Management",
            description: "Manage customer and staff accounts.",
            icon: Users,
            link: "/admin/users",
          },
          {
            title: "Store Management",
            description: "View and manage pharmacy store information.",
            icon: Package,
            link: "/admin/stores",
          },
          {
            title: "Inventory Import",
            description:
              "Upload a CSV file to create or update store inventory.",
            icon: ClipboardList,
            link: "/admin/inventory",
          },
          {
            title: "Platform Overview",
            description: "Monitor platform activity and operations.",
            icon: Activity,
            link: "/admin/overview",
          },
          {
            title: "Refill Review",
            description:
              "Review and manage pending customer refill requests.",
            icon: ShieldCheck,
            link: "/pharmacist/refills",
          },
        ];

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-emerald-800 to-emerald-700 p-7 text-white shadow-sm sm:p-10">
          <p className="text-sm font-medium text-emerald-100">
            Welcome, {user.full_name}
          </p>

          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {roleTitle}
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-6 text-emerald-100">
            {description}
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium">
            <ShieldCheck size={15} />
            Signed in as {user.role}
          </div>
        </div>

        <section className="mt-10">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Your workspace
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Access the tools and features available for your account.
            </p>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {dashboardItems.map((item) => {
              const Icon = item.icon;

              return (
                <article
                  key={item.title}
                  className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-md"
                >
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100">
                    <Icon size={23} />
                  </div>

                  <h3 className="mt-5 font-semibold text-slate-900">
                    {item.title}
                  </h3>

                  <p className="mt-2 min-h-12 text-sm leading-6 text-slate-500">
                    {item.description}
                  </p>

                  <Link
                    to={item.link}
                    className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 transition hover:text-emerald-900"
                  >
                    Open feature
                    <span aria-hidden="true">→</span>
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="font-semibold text-slate-900">
              Account information
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Your account details and current access status.
            </p>
          </div>

          <dl className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-slate-500">Full name</dt>
              <dd className="mt-1 font-medium text-slate-800">
                {user.full_name}
              </dd>
            </div>

            <div>
              <dt className="text-sm text-slate-500">Email address</dt>
              <dd className="mt-1 break-all font-medium text-slate-800">
                {user.email}
              </dd>
            </div>

            <div>
              <dt className="text-sm text-slate-500">Account role</dt>
              <dd className="mt-1 font-medium capitalize text-slate-800">
                {user.role}
              </dd>
            </div>

            <div>
              <dt className="text-sm text-slate-500">Account status</dt>
              <dd
                className={`mt-1 font-medium ${
                  user.is_active ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {user.is_active ? "Active" : "Inactive"}
              </dd>
            </div>
          </dl>
        </section>

        <footer className="mt-10 border-t border-slate-200 py-6 text-center text-xs text-slate-400">
          MediFlow Pharmacy Platform
        </footer>
      </section>
    </main>
  );
}
