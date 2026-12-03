"use client";

import { useState, useTransition } from "react";
import { Loader2, Lock, User, Wallet } from "lucide-react";
import { acceptInvitation } from "@/app/actions/invitations";

interface AcceptInviteFormProps {
  token: string;
  email: string;
}

export function AcceptInviteForm({ token, email }: AcceptInviteFormProps) {
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await acceptInvitation({ token, fullName, password });
      if (res && !res.success) {
        setErrorMsg(res.error || "Não foi possível ativar o convite.");
      }
    });
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-zinc-800 dark:bg-[#121215]">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#10B981] text-white">
          <Wallet className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold">Aceitar Convite</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
          Cria a tua conta para <strong>{email}</strong>
        </p>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium">Nome Completo</label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="O teu nome"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-[#10B981] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">Palavra-passe</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-[#10B981] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 dark:bg-[#34D399] dark:text-zinc-950"
        >
          {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Ativar Acesso
        </button>
      </form>
    </div>
  );
}
