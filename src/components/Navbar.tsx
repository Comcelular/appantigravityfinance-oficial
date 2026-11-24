"use client";

import { useTransition } from "react";
import { logout } from "@/app/auth/actions";
import { LogOut, User, Wallet } from "lucide-react";

interface NavbarProps {
  userEmail: string;
}

export function Navbar({ userEmail }: NavbarProps) {
  const [isPending, startTransition] = useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await logout();
    });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              Finanças Pessoais
            </h1>
            <p className="text-xs text-slate-500">Gestão de Extratos e Transações</p>
          </div>
        </div>

        {/* User & Logout */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <User className="h-3.5 w-3.5 text-slate-500" />
            <span className="max-w-[200px] truncate">{userEmail}</span>
          </div>

          <button
            onClick={handleLogout}
            disabled={isPending}
            title="Terminar Sessão"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:opacity-60 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isPending ? "A sair..." : "Sair"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
