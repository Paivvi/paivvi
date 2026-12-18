"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { DueTodayBanner } from "@/components/due-today-banner";
import { InboxBadge } from "@/components/inbox-badge";
import { MAX_MOBILE_NAV, NAV_ITEMS, parseMobileNav } from "@/lib/nav";
import type { DueToday } from "@/lib/types";

const MIN_WIDTH = 210;
const MAX_WIDTH = 420;
const DEFAULT_WIDTH = 260;
const COLLAPSED_WIDTH = 72;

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

function UserAvatar({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn("h-9 w-9 rounded-full object-cover", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full bg-brand-950 text-xs font-bold text-white",
        className
      )}
    >
      {initials(name) || "P"}
    </span>
  );
}

export function Shell({
  user,
  pendingInbox,
  dueToday,
  mobileNav,
  children,
}: {
  user: { name: string; email: string; avatarUrl?: string | null };
  pendingInbox: number;
  dueToday: DueToday;
  mobileNav?: string[] | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [collapsed, setCollapsed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobileItems = parseMobileNav(
    mobileNav ? JSON.stringify(mobileNav) : null
  )
    .map((href) => NAV_ITEMS.find((item) => item.href === href))
    .filter((item): item is (typeof NAV_ITEMS)[number] => Boolean(item));
  const compactMobileNav = mobileItems.length >= MAX_MOBILE_NAV;

  useEffect(() => {
    const savedWidth = Number(window.localStorage.getItem("paivvi.sidebar.width"));
    if (Number.isFinite(savedWidth) && savedWidth >= MIN_WIDTH && savedWidth <= MAX_WIDTH) {
      setWidth(savedWidth);
    }
    setCollapsed(window.localStorage.getItem("paivvi.sidebar.collapsed") === "1");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem("paivvi.sidebar.width", String(width));
  }, [width, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem("paivvi.sidebar.collapsed", collapsed ? "1" : "0");
  }, [collapsed, hydrated]);

  useEffect(() => {
    if (!dragging) return;
    document.body.classList.add("select-none", "cursor-col-resize");
    const onMove = (event: PointerEvent) => {
      setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, event.clientX)));
    };
    const onUp = () => {
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      document.body.classList.remove("select-none", "cursor-col-resize");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragging]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    // Ao voltar de telas com campos e teclado aberto, o navegador pode restaurar
    // um scroll lateral antigo e deixar o Painel deslocado para o lado.
    const align = () => {
      if (window.scrollX !== 0) window.scrollTo(0, window.scrollY);
    };
    align();
    const timer = window.setTimeout(align, 250);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileMenuOpen]);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarWidth = collapsed ? COLLAPSED_WIDTH : width;

  return (
    <div
      className="min-h-dvh md:pl-[var(--sidebar-width)]"
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
    >
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-brand-600/40 bg-brand-500 md:flex",
          !dragging && "transition-[width] duration-200"
        )}
        style={{ width: sidebarWidth }}
      >
        {collapsed ? (
          <Link
            href="/"
            className="flex justify-center px-3 py-5"
            aria-label="Paivvi — Início"
            title="Paivvi — Início"
          >
            <Image
              src="/brand/paivvi-isotipo-white.png"
              alt="Paivvi"
              width={512}
              height={512}
              priority
              className="h-9 w-9 object-contain"
            />
          </Link>
        ) : (
          <div className="px-5 py-6">
            <Link href="/" aria-label="Paivvi — Início" title="Paivvi — Início">
              <Image
                src="/brand/paivvi-logo-white.png"
                alt="Paivvi"
                width={1324}
                height={561}
                priority
                className="h-auto w-full max-w-[210px] object-contain object-left"
              />
            </Link>
          </div>
        )}

        <nav className={cn("mt-2 flex-1 space-y-1", collapsed ? "px-2" : "px-3")}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={item.href === "/captura" ? false : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex items-center rounded-xl text-sm font-medium transition",
                  collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-2.5",
                  active
                    ? "bg-white text-brand-800 shadow-sm"
                    : "text-brand-950 hover:bg-white/20 hover:text-brand-950"
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {collapsed ? (
                  <>
                    {item.href === "/captura" ? (
                      <InboxBadge
                        initialCount={pendingInbox}
                        variant="dot"
                        className="right-2 top-2 ring-brand-500"
                      />
                    ) : null}
                    <span className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-brand-950 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg group-hover:block">
                      {item.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex-1">{item.label}</span>
                    {item.href === "/captura" ? (
                      <InboxBadge initialCount={pendingInbox} />
                    ) : null}
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        <div className={cn("pb-1", collapsed ? "px-2" : "px-3")}>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className={cn(
              "flex w-full items-center rounded-xl text-xs font-semibold text-brand-950/80 transition hover:bg-white/20 hover:text-brand-950",
              collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2"
            )}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Recolher menu</span>
              </>
            )}
          </button>
        </div>

        <div className={cn("border-t border-brand-600/40", collapsed ? "p-2" : "p-3")}>
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Link
                href="/config"
                aria-label="Ajustes e perfil"
                title={`${user.name} — Ajustes`}
                className="rounded-full ring-2 ring-transparent transition hover:ring-white/60"
              >
                <UserAvatar name={user.name} src={user.avatarUrl} className="h-9 w-9" />
              </Link>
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
          ) : (
            <div className="flex items-center gap-3 rounded-xl px-2 py-2">
              <Link
                href="/config"
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg"
                aria-label="Ajustes e perfil"
                title="Ajustes e perfil"
              >
                <UserAvatar name={user.name} src={user.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-brand-950">{user.name}</p>
                  <p className="truncate text-[11px] text-brand-950/90">{user.email}</p>
                </div>
              </Link>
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
          )}
        </div>

        {!collapsed ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Redimensionar menu"
            onPointerDown={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDoubleClick={() => setWidth(DEFAULT_WIDTH)}
            className="absolute -right-1 top-0 h-full w-2 cursor-col-resize touch-none bg-transparent transition hover:bg-white/30"
          />
        ) : null}
      </aside>

      <header className="safe-top sticky top-0 z-20 flex items-center justify-between gap-3 rounded-b-2xl border-b border-brand-600/40 bg-brand-500 px-4 py-2 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-xl p-2 text-brand-950/80 transition hover:bg-white/20 hover:text-brand-950"
            aria-label="Abrir menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-main-menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" aria-label="Paivvi — Início" className="min-w-0">
            <Image
              src="/brand/paivvi-logo-white.png"
              alt="Paivvi"
              width={1324}
              height={561}
              priority
              className="h-10 w-auto"
            />
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/config"
            className="rounded-full p-1.5 text-brand-950/75 transition hover:bg-white/20 hover:text-brand-950"
            aria-label="Ajustes"
            title="Ajustes"
          >
            <Settings className="h-5 w-5" />
          </Link>
          <Link
            href="/config"
            aria-label="Perfil e ajustes"
            title="Perfil e ajustes"
            className="rounded-full ring-2 ring-transparent transition hover:ring-white/60"
          >
            <UserAvatar
              name={user.name}
              src={user.avatarUrl}
              className="h-9 w-9 text-[11px]"
            />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-7xl overflow-x-clip px-4 pb-28 pt-5 md:px-8 md:pb-12 md:pt-8">
        <DueTodayBanner dueToday={dueToday} />
        {children}
      </main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div
          className="mx-auto grid max-w-md items-end gap-0.5 px-2 pb-1 pt-2"
          style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
        >
          {mobileItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            if (item.href === "/captura") {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className="flex min-w-0 flex-col items-center gap-1"
                  aria-label={item.label}
                >
                  <span
                    className={cn(
                      "relative -mt-6 flex items-center justify-center rounded-2xl bg-brand-500 text-brand-950 shadow-lg shadow-brand-500/30 ring-4 ring-brand-50 transition",
                      compactMobileNav ? "h-12 w-12" : "h-14 w-14",
                      active && "shadow-[0_0_28px_rgba(86,196,200,0.75)]"
                    )}
                  >
                    <Icon className={compactMobileNav ? "h-5 w-5" : "h-6 w-6"} />
                    <InboxBadge initialCount={pendingInbox} variant="dot" />
                  </span>
                  <span
                    className={cn(
                      "w-full truncate text-center font-medium",
                      compactMobileNav ? "text-[9px]" : "text-[10px]",
                      active ? "text-brand-800" : "text-slate-500"
                    )}
                  >
                    {item.shortLabel ?? item.label}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={item.href === "/captura" ? false : undefined}
                className={cn(
                  "relative flex min-w-0 flex-col items-center gap-1 rounded-xl py-1.5 font-medium transition",
                  active
                    ? "bg-brand-50/80 text-brand-800"
                    : "text-slate-500 hover:bg-brand-50/60"
                )}
              >
                {active ? (
                  <span className="absolute -top-1 h-1 w-6 rounded-full bg-brand-500 shadow-[0_0_12px_2px_rgba(86,196,200,0.9)]" />
                ) : null}
                <Icon
                  className={cn(
                    "h-5 w-5",
                    active &&
                      "drop-shadow-[0_0_6px_rgba(86,196,200,0.95)]"
                  )}
                />
                <span
                  className={cn(
                    "w-full truncate text-center",
                    compactMobileNav ? "text-[9px]" : "text-[10px]"
                  )}
                >
                  {item.shortLabel ?? item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {mobileMenuOpen ? (
        <div
          id="mobile-main-menu"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu principal"
        >
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
          />
          <div className="safe-top safe-bottom absolute inset-y-0 left-0 flex w-[86%] max-w-xs flex-col rounded-r-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Paivvi — Início"
                className="min-w-0"
              >
                <Image
                  src="/brand/paivvi-logo.png"
                  alt="Paivvi"
                  width={1324}
                  height={561}
                  className="h-10 w-auto object-contain object-left"
                />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar menu"
                autoFocus
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={item.href === "/captura" ? false : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "bg-brand-50 text-brand-800"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-800"
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.href === "/captura" ? (
                      <InboxBadge initialCount={pendingInbox} />
                    ) : null}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-slate-100 p-3">
              <Link
                href="/config"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-100"
              >
                <UserAvatar name={user.name} src={user.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                </div>
                <Settings className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                Sair
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
