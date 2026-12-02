"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ReceiptText,
  Search,
  Settings,
  ShieldAlert,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const navigation: Array<{ label: string; href: string; icon: LucideIcon }> = [
  { label: "Контролна табла", href: "/dashboard", icon: LayoutDashboard },
  { label: "Вработени", href: "/employees", icon: Users },
  { label: "Присутност", href: "/attendance", icon: Clock3 },
  { label: "Проекти", href: "/projects", icon: BriefcaseBusiness },
  { label: "Задачи", href: "/tasks", icon: ClipboardCheck },
  { label: "Дневни извештаи", href: "/reports", icon: FileText },
  { label: "Платен списoк", href: "/payroll", icon: WalletCards },
  { label: "Плаќања", href: "/payments", icon: ReceiptText },
  { label: "Материјали", href: "/materials", icon: Package },
  { label: "Трошоци", href: "/expenses", icon: Building2 },
  { label: "Опрема", href: "/equipment", icon: HardHat },
  { label: "Пораки", href: "/messages", icon: MessageSquare },
  { label: "Инциденти", href: "/incidents", icon: ShieldAlert },
];

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await createClient().auth.signOut();
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#07172B] text-white transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between px-5">
          <Link href="/dashboard" className="flex items-center gap-3 font-semibold">
            <span className="grid size-10 place-items-center rounded-xl bg-[#28C5F5] text-[#07172B]">
              <Building2 size={21} />
            </span>
            Construction OS
          </Link>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Затвори">
            <X />
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {navigation.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active
                    ? "bg-[#28C5F5] font-semibold text-[#07172B]"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <Link href="/settings" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 hover:bg-white/8">
            <Settings size={18} /> Поставки
          </Link>
        </div>
      </aside>

      {open && (
        <button
          aria-label="Затвори навигација"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Отвори навигација">
              <Menu />
            </button>
            <div>
              <p className="text-xs text-slate-400">Construction OS</p>
              <h1 className="text-lg font-bold text-[#07172B]">{title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="hidden h-10 w-64 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-400 md:flex">
              <Search size={16} /> Пребарај…
            </button>
            <Link href="/notifications" aria-label="Известувања" className="relative grid size-10 place-items-center rounded-lg border border-slate-200 text-slate-600">
              <Bell size={19} />
              <span className="absolute right-2 top-2 size-2 rounded-full bg-red-500" />
            </Link>
            <button className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-2">
              <span className="grid size-7 place-items-center rounded-md bg-[#07172B] text-xs font-bold text-white">АД</span>
              <ChevronDown size={14} className="hidden sm:block" />
            </button>
            <button onClick={logout} aria-label="Одјава" className="grid size-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
