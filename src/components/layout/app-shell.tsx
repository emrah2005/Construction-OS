"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  ClipboardCheck,
  CircleUser,
  Clock3,
  CreditCard,
  FileText,
  Globe,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Search,
  Settings,
  Sun,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePreferences } from "@/i18n/client";
import type { AppRole } from "@/lib/permissions/auth";

export interface ShellUser {
  fullName: string;
  email: string;
  role: AppRole;
  companyName: string;
}

interface NavItem {
  labelKey: keyof ReturnType<typeof usePreferences>["t"]["nav"];
  href: string;
  icon: LucideIcon;
  group?: "operational" | "finance" | "team";
}

const managerNav: NavItem[] = [
  { labelKey: "dashboard", href: "/dashboard", icon: LayoutDashboard, group: "operational" },
  { labelKey: "employees", href: "/employees", icon: Users, group: "operational" },
  { labelKey: "attendance", href: "/attendance", icon: Clock3, group: "operational" },
  { labelKey: "projects", href: "/projects", icon: BriefcaseBusiness, group: "operational" },
  { labelKey: "tasks", href: "/tasks", icon: ClipboardCheck, group: "operational" },
  { labelKey: "dailyReports", href: "/reports", icon: FileText, group: "operational" },
  { labelKey: "payroll", href: "/payroll", icon: WalletCards, group: "finance" },
  { labelKey: "expenses", href: "/expenses", icon: Receipt, group: "finance" },
  { labelKey: "reports", href: "/analytics", icon: BarChart3, group: "team" },
  { labelKey: "settings", href: "/settings", icon: Settings, group: "team" },
  { labelKey: "billing", href: "/billing", icon: CreditCard, group: "team" },
];

const workerNav: NavItem[] = [
  { labelKey: "home", href: "/worker/attendance", icon: Home },
  { labelKey: "myTasks", href: "/my-tasks", icon: ClipboardCheck },
  { labelKey: "myReports", href: "/worker/reports/new", icon: FileText },
  { labelKey: "mySalary", href: "/my-salary", icon: WalletCards },
  { labelKey: "profile", href: "/worker/profile", icon: CircleUser },
];

export function AppShell({
  title,
  user,
  children,
}: {
  title: string;
  user: ShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t, theme, toggleTheme } = usePreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [subscription, setSubscription] = useState<{
    status: string;
    trialEndsAt: string | null;
    daysLeft: number | null;
  } | null>(null);

  const isWorker = user.role === "WORKER";
  const navItems = isWorker ? workerNav : managerNav;

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function loadUnread() {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      if (active) setUnreadCount(count ?? 0);
    }

    async function loadSubscription() {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser || !active) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("companies(subscription_status, trial_ends_at)")
        .eq("id", authUser.id)
        .maybeSingle();
      const company = Array.isArray(profile?.companies)
        ? profile?.companies[0]
        : profile?.companies;
      if (company?.subscription_status) {
        const trialEndsAt = company.trial_ends_at ?? null;
        const daysLeft =
          company.subscription_status === "trialing" && trialEndsAt
            ? Math.max(
                0,
                Math.ceil(
                  (new Date(trialEndsAt).getTime() - Date.now()) / 86_400_000,
                ),
              )
            : null;
        setSubscription({
          status: company.subscription_status,
          trialEndsAt,
          daysLeft,
        });
      }
    }

    void loadUnread();
    void loadSubscription();

    const channel = supabase
      .channel("shell-notifications")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          void loadUnread();
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  async function handleLogout() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const trialDaysLeft =
    subscription && !isWorker ? subscription.daysLeft : null;

  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "CO";

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-16 lg:pb-0 dark:bg-slate-950">
      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col bg-[#07172B] text-white transition-transform lg:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-5">
          <Link
            href={isWorker ? "/worker/attendance" : "/dashboard"}
            className="flex items-center gap-3 font-semibold"
          >
            <Image
              src="/logo.png"
              alt="Construction OS"
              width={40}
              height={40}
              className="size-10 rounded-xl"
            />
            <div className="leading-tight">
              <span className="block text-sm font-bold">Construction OS</span>
              <span className="block max-w-[140px] truncate text-[11px] font-normal text-slate-400">
                {user.companyName}
              </span>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
            onClick={() => setDrawerOpen(false)}
            aria-label={t.common.close}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
          {isWorker ? (
            <div className="space-y-1">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/worker/attendance" && pathname.startsWith(`${item.href}/`));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                      active
                        ? "bg-[#28C5F5] font-semibold text-[#07172B]"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon size={18} />
                    {t.nav[item.labelKey]}
                  </Link>
                );
              })}
            </div>
          ) : (
            (["operational", "finance", "team"] as const).map((groupKey) => {
              const items = navItems.filter((item) => item.group === groupKey);
              if (items.length === 0) return null;
              return (
                <div key={groupKey} className="mb-4 last:mb-0">
                  <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    {t.navGroups[groupKey]}
                  </p>
                  <div className="space-y-1">
                    {items.map((item) => {
                      const active =
                        pathname === item.href ||
                        (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setDrawerOpen(false)}
                          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                            active
                              ? "bg-[#28C5F5] font-semibold text-[#07172B]"
                              : "text-slate-300 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Icon size={18} />
                          {t.nav[item.labelKey]}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <div className="mt-2 flex items-center justify-between rounded-lg bg-white/5 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
              <p className="text-[11px] text-[#28C5F5]">{t.roles[user.role]}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.nav.logout}
              title={t.nav.logout}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          aria-label={t.common.close}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:h-20 lg:px-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              onClick={() => setDrawerOpen(true)}
              aria-label="Menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <p className="hidden text-xs text-slate-400 sm:block">Construction OS</p>
              <h1 className="text-base font-bold text-[#07172B] sm:text-lg dark:text-white">
                {title}
              </h1>
            </div>
          </div>

          {!isWorker && (
            <form
              className="hidden md:block"
              onSubmit={(event) => {
                event.preventDefault();
                const q = String(new FormData(event.currentTarget).get("q") || "").trim();
                if (q) router.push(`/tasks?search=${encodeURIComponent(q)}`);
              }}
            >
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  name="q"
                  placeholder="Пребарај…"
                  className="h-9 w-56 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </form>
          )}

          <div className="flex items-center gap-2">
            {/* Language switcher MK / EN */}
            <button
              type="button"
              onClick={() => setLocale(locale === "mk" ? "en" : "mk")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Language / Јазик"
            >
              <Globe size={15} />
              {locale.toUpperCase()}
            </button>

            {/* Theme switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* Notifications */}
            <Link
              href="/notifications"
              aria-label={t.nav.notifications}
              className="relative grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>

            {/* User badge */}
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 sm:flex dark:border-slate-700">
              <span className="grid size-6 place-items-center rounded-md bg-[#07172B] text-[11px] font-bold text-[#28C5F5]">
                {initials}
              </span>
              <span className="max-w-[120px] truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                {user.fullName}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.nav.logout}
              title={t.nav.logout}
              className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        {trialDaysLeft !== null && pathname !== "/billing" && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-800 lg:px-8 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Пробен период: {trialDaysLeft} {trialDaysLeft === 1 ? "ден" : "дена"} останати.{" "}
            <Link href="/billing" className="underline hover:text-amber-900 dark:hover:text-amber-100">
              Изберете план
            </Link>
          </div>
        )}

        <main className="mx-auto max-w-[1440px] p-4 lg:p-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation for Workers */}
      {isWorker && (
        <nav
          aria-label="Worker Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-slate-900"
        >
          {workerNav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                  active
                    ? "text-[#0B91B6] dark:text-[#28C5F5]"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon size={19} />
                <span className="truncate">{t.nav[item.labelKey]}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
