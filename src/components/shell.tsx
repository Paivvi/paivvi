"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  CreditCard,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { DueTodayBanner } from "@/components/due-today-banner";
import type { DueToday } from "@/lib/types";

const NAV = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/receitas", label: "Receitas", icon: TrendingUp },
  { href: "/despesas", label: "Despesas", icon: TrendingDown },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/captura", label: "Captura", icon: Plus },
  { href: "/categorias", label: "Categorias", icon: Tags },
  { href: "/contas", label: "Contas", icon: Wallet },
  { href: "/config", label: "Ajustes", icon: Settings },
];

const MOBILE_NAV: Array<{
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  primary?: boolean;
}> = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/receitas", label: "Receitas", icon: TrendingUp },
  { href: "/captura", label: "Novo", icon: Plus, primary: true },
  { href: "/despesas", label: "Despesas", icon: TrendingDown },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/contas", label: "Contas", icon: Wallet },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({
  user,
  pendingInbox,
  dueToday,
  children,
}: {
  user: { name: string; email: string };
  pendingInbox: number;
  dueToday: DueToday;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-brand-600/40 bg-brand-500 md:flex">
        <div className="flex flex-col gap-2 px-5 py-6">
          <Image
            src="/brand/paivvi-logo-white.png"
            alt="Paivvi"
            width={1324}
            height={561}
            priority
            className="h-9 w-auto self-start"
          />
        </div>

        <nav className="mt-2 flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-white text-brand-800 shadow-sm"
                    : "text-brand-950 hover:bg-white/20 hover:text-brand-950"
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="flex-1">{item.label}</span>
                {item.href === "/captura" && pendingInbox > 0 ? (
                  <span className="rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">
                    {pendingInbox}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-brand-600/40 p-3">
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-950 text-xs font-bold text-white">
              {initials(user.name) || "P"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-brand-950">{user.name}</p>
              <p className="truncate text-[11px] text-brand-950/90">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="rounded-lg p-2 text-brand-950/70 transition hover:bg-white/20 hover:text-brand-950 disabled:opacity-50"
              aria-label="Sair"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="safe-top sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-brand-600/40 bg-brand-500 px-4 py-3 md:hidden">
          <div className="flex items-center gap-2.5">
            <Image
              src="/brand/paivvi-logo-white.png"
              alt="Paivvi"
              width={1324}
              height={561}
              priority
              className="h-7 w-auto"
            />
          </div>
          <Link
            href="/config"
            className="flex items-center gap-2"
            aria-label="Ajustes"
            title="Ajustes"
          >
            <Settings className="h-4 w-4 text-brand-950/70" />
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-950 text-[11px] font-bold text-white">
              {initials(user.name) || "P"}
            </span>
          </Link>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-5 md:px-8 md:pb-12 md:pt-8">
          <DueTodayBanner dueToday={dueToday} />
          {children}
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-6 items-end px-2 pb-1 pt-2">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            if (item.primary) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex flex-col items-center gap-1"
                  aria-label={item.label}
                >
                  <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-brand-950 shadow-lg shadow-brand-500/30 ring-4 ring-brand-50">
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="text-[10px] font-medium text-brand-800">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition",
                  active ? "text-brand-700" : "text-slate-500"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.href === "/captura" && pendingInbox > 0 ? (
                  <span className="absolute right-2 top-0 h-2 w-2 rounded-full bg-rose-500" />
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
