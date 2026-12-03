"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { LogOut, User, Wallet } from "lucide-react";
import { logout } from "@/app/auth/actions";
import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { GlobalFilterBar } from "@/components/layout/GlobalFilterBar";
import { FINANCIAL_ROUTES, NAV_ITEMS } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

interface AppShellProps {
  profile: Pick<Profile, "email" | "full_name" | "role">;
  children: ReactNode;
}

export function AppShell({ profile, children }: AppShellProps) {
  const pathname = usePathname();
  const { buildHrefWithFilters } = useGlobalFilters();
  const [isLoggingOut, startTransition] = useTransition();

  const showGlobalFilterBar = FINANCIAL_ROUTES.has(pathname);
  const displayName = profile.full_name?.trim() || profile.email;

  const handleLogout = () => {
    startTransition(async () => {
      await logout();
    });
  };

  const getItemHref = (href: string, isFinancialPage: boolean) => {
    return isFinancialPage ? buildHrefWithFilters(href) : href;
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#09090B] dark:text-[#F4F4F5]">
      {/* Sidebar Desktop (240px fixa à esquerda) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-60 lg:flex-col border-r border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#121215]">
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-zinc-800">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#10B981] text-white shadow-sm shadow-emerald-500/20 dark:bg-[#34D399] dark:text-zinc-950">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight">Finanças</p>
            <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
              Gestão Pessoal
            </p>
          </div>
        </div>

        {/* Navegação */}
        <nav
          aria-label="Navegação principal"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={getItemHref(item.href, item.isFinancialPage)}
                className={cn(
                  "group flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive
                      ? "text-[#10B981] dark:text-[#34D399]"
                      : "text-slate-400 group-hover:text-slate-700 dark:text-zinc-500 dark:group-hover:text-zinc-200"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Rodapé da Sidebar: Utilizador + Tema + Sair */}
        <div className="border-t border-slate-200 p-3 space-y-2.5 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 dark:bg-zinc-900">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#10B981] dark:bg-emerald-500/15 dark:text-[#34D399]">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
                {displayName}
              </p>
              <p className="truncate text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                {profile.role}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle className="flex-1" />
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              title="Terminar Sessão"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-[#EF4444] disabled:opacity-60 dark:border-zinc-800 dark:bg-[#121215] dark:text-zinc-200 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-[#F87171]"
            >
              <LogOut className="h-4 w-4" />
              <span>{isLoggingOut ? "..." : "Sair"}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Wrapper Principal */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Top Header Mobile (< lg) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:hidden dark:border-zinc-800 dark:bg-[#121215]/95">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981] text-white dark:bg-[#34D399] dark:text-zinc-950">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">Finanças Pessoais</span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              aria-label="Terminar Sessão"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:text-[#EF4444] dark:border-zinc-800 dark:bg-[#121215] dark:text-zinc-200 dark:hover:text-[#F87171]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Barra de Filtros Global (Páginas Financeiras) */}
        {showGlobalFilterBar && <GlobalFilterBar />}

        {/* Conteúdo da Página */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Bar Mobile (< lg) */}
      <nav
        aria-label="Navegação móvel"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden dark:border-zinc-800 dark:bg-[#121215]/95"
      >
        <div className="grid grid-cols-6 gap-0.5 px-1 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={getItemHref(item.href, item.isFinancialPage)}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors",
                  isActive
                    ? "bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]"
                    : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="max-w-full truncate leading-none">
                  {item.mobileLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
