"use client";

import { useState, useTransition } from "react";
import {
  Ban,
  Check,
  Copy,
  Edit2,
  Loader2,
  Mail,
  Plus,
  Repeat,
  Save,
  Send,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  createHybridInvitation,
  deleteMerchantRule,
  revokeInvitation,
  updateProfileName,
  upsertMerchantRule,
} from "@/app/actions/settings";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn, formatDate } from "@/lib/utils";
import type {
  Category,
  Goal,
  Invitation,
  MerchantRule,
  Profile,
  TransactionNature,
} from "@/types/database";

interface SettingsClientProps {
  profile: Profile;
  profilesList: Profile[];
  invitations: Invitation[];
  rules: MerchantRule[];
  categories: Category[];
  goals: Goal[];
  appOrigin: string;
}

export function SettingsClient({
  profile,
  profilesList,
  invitations,
  rules,
  categories,
  goals,
  appOrigin,
}: SettingsClientProps) {
  // Perfil
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Convites Híbridos
  const [inviteEmail, setInviteEmail] = useState("");
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);
  const [inviteStatusMsg, setInviteStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Regras
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<MerchantRule | null>(null);
  const [matchPattern, setMatchPattern] = useState("");
  const [cleanDisplayName, setCleanDisplayName] = useState("");
  const [targetCategoryId, setTargetCategoryId] = useState("");
  const [targetGoalId, setTargetGoalId] = useState("");
  const [targetNature, setTargetNature] = useState<"" | TransactionNature>("");
  const [isRecurring, setIsRecurring] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const goalMap = new Map(goals.map((g) => [g.id, g]));

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedMsg(null);
    setErrorMsg(null);
    startTransition(async () => {
      const res = await updateProfileName(fullName);
      if (res.success) {
        setProfileSavedMsg("Perfil atualizado.");
      } else {
        setErrorMsg(res.error || "Erro ao atualizar perfil.");
      }
    });
  };

  const handleCreateInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInviteStatusMsg(null);
    setLatestInviteLink(null);

    startTransition(async () => {
      const res = await createHybridInvitation(inviteEmail);
      if (res.success && res.data) {
        setInviteEmail("");
        setLatestInviteLink(res.data.inviteLink);
        setInviteStatusMsg(res.data.emailMessage || "Convite gerado com sucesso.");
      } else {
        setErrorMsg(res.error || "Erro ao criar convite.");
      }
    });
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg("Não foi possível copiar automaticamente.");
    }
  };

  const handleRevoke = (id: string) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await revokeInvitation(id);
      if (!res.success) {
        setErrorMsg(res.error || "Erro ao revogar convite.");
      }
    });
  };

  const openNewRule = () => {
    setEditingRule(null);
    setMatchPattern("");
    setCleanDisplayName("");
    setTargetCategoryId("");
    setTargetGoalId("");
    setTargetNature("");
    setIsRecurring(false);
    setErrorMsg(null);
    setRuleModalOpen(true);
  };

  const openEditRule = (rule: MerchantRule) => {
    setEditingRule(rule);
    setMatchPattern(rule.match_pattern);
    setCleanDisplayName(rule.clean_display_name || "");
    setTargetCategoryId(rule.target_category_id || "");
    setTargetGoalId(rule.target_goal_id || "");
    setTargetNature(rule.target_nature || "");
    setIsRecurring(rule.is_recurring);
    setErrorMsg(null);
    setRuleModalOpen(true);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await upsertMerchantRule({
        id: editingRule?.id,
        matchPattern,
        cleanDisplayName: cleanDisplayName || null,
        targetCategoryId: targetCategoryId || null,
        targetGoalId: targetGoalId || null,
        targetNature: targetNature || null,
        isRecurring,
      });

      if (res.success) {
        setRuleModalOpen(false);
      } else {
        setErrorMsg(res.error || "Erro ao guardar regra.");
      }
    });
  };

  const handleDeleteRule = (id: string) => {
    startTransition(async () => {
      const res = await deleteMerchantRule(id);
      if (!res.success) {
        setErrorMsg(res.error || "Erro ao apagar regra.");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Configurações
        </h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Aparência, convites híbridos (Link WhatsApp + Resend) e regras automáticas de estabelecimentos.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30">
          {errorMsg}
        </div>
      )}

      {/* 1. Perfil e Aparência */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
          <h2 className="text-base font-semibold">Perfil & Aparência</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Personaliza o teu nome de exibição e alterna entre o tema claro e escuro.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">E-mail</label>
              <input
                type="text"
                disabled
                value={profile.email}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Nome Completo
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="O teu nome"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 dark:bg-[#34D399] dark:text-zinc-950"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar
                </button>
              </div>
              {profileSavedMsg && (
                <p className="mt-1.5 text-xs text-[#10B981] dark:text-[#34D399]">
                  {profileSavedMsg}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-zinc-800">
              <div>
                <p className="text-xs font-semibold">Tema da Interface</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Guarda automaticamente no teu perfil
                </p>
              </div>
              <ThemeToggle />
            </div>
          </form>
        </div>

        {/* 2. Convites Híbridos */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#10B981] dark:text-[#34D399]" />
            <h2 className="text-base font-semibold">
              Convites Híbridos (WhatsApp + E-mail)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Gera um link único copiável para partilhar via WhatsApp e envia o convite automaticamente via Resend.
          </p>

          <form onSubmit={handleCreateInvite} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="email@exemplo.com"
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 dark:bg-[#34D399] dark:text-zinc-950"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Convidar
            </button>
          </form>

          {latestInviteLink && (
            <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              {inviteStatusMsg && (
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  {inviteStatusMsg}
                </p>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={latestInviteLink}
                  className="flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-zinc-700 dark:bg-[#121215] dark:text-zinc-200"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(latestInviteLink, "latest")}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {copiedId === "latest" ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar Link
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Utilizadores Ativos & Convites */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold">Utilizadores Ativos</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums dark:bg-zinc-800">
              {profilesList.length}
            </span>
          </div>

          <ul className="divide-y divide-slate-100 text-xs dark:divide-zinc-800">
            {profilesList.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {u.full_name || u.email}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                    {u.email}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase dark:bg-zinc-800">
                  <Shield className="h-3 w-3 text-[#10B981]" />
                  {u.role}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Convites Emitidos</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums dark:bg-zinc-800">
              {invitations.length}
            </span>
          </div>

          {invitations.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Nenhum convite emitido ainda.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs dark:divide-zinc-800">
              {invitations.map((inv) => {
                const link = `${appOrigin}/convite/${inv.token}`;
                return (
                  <li
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{inv.email}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        Expira em {formatDate(inv.expires_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          inv.status === "ACCEPTED"
                            ? "bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]"
                            : inv.status === "REVOKED"
                            ? "bg-red-50 text-[#EF4444] dark:bg-red-500/10 dark:text-[#F87171]"
                            : "bg-amber-50 text-[#F59E0B] dark:bg-amber-500/10"
                        )}
                      >
                        {inv.status}
                      </span>

                      {inv.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopy(link, inv.id)}
                            title="Copiar Link de Convite"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            {copiedId === inv.id ? (
                              <Check className="h-3.5 w-3.5 text-[#10B981]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevoke(inv.id)}
                            disabled={isPending}
                            title="Revogar convite"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-[#EF4444] dark:border-zinc-700 dark:hover:bg-red-950/30"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* 4. Gestão de Regras Automáticas e Recorrências */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#10B981] dark:text-[#34D399]" />
              <h2 className="text-base font-semibold">
                Regras de Estabelecimentos & Recorrências
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Padrões aplicados automaticamente durante a importação CSV/XLSX (`merchant_rules`).
            </p>
          </div>

          <button
            type="button"
            onClick={openNewRule}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 dark:bg-[#34D399] dark:text-zinc-950"
          >
            <Plus className="h-4 w-4" />
            Nova Regra
          </button>
        </div>

        {rules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400 dark:border-zinc-800">
            Nenhuma regra automática definida ainda. Podes criar regras aqui ou ao editar qualquer transação.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-zinc-800">
              <thead>
                <tr className="bg-slate-50 text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
                  <th className="px-3.5 py-2.5 font-medium">Padrão</th>
                  <th className="px-3.5 py-2.5 font-medium">Nome Limpo</th>
                  <th className="px-3.5 py-2.5 font-medium">Categoria / Meta</th>
                  <th className="px-3.5 py-2.5 font-medium">Natureza</th>
                  <th className="px-3.5 py-2.5 font-medium">Recorrente</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {rules.map((rule) => {
                  const cat = rule.target_category_id
                    ? categoryMap.get(rule.target_category_id)
                    : null;
                  const goal = rule.target_goal_id
                    ? goalMap.get(rule.target_goal_id)
                    : null;

                  return (
                    <tr key={rule.id}>
                      <td className="px-3.5 py-2.5 font-mono font-medium">
                        {rule.match_pattern}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {rule.clean_display_name || "-"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {cat ? cat.name : goal ? `Meta: ${goal.name}` : "-"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {rule.target_nature || "Automática"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {rule.is_recurring ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#F59E0B] dark:bg-amber-500/10">
                            <Repeat className="h-3 w-3" />
                            Fixa
                          </span>
                        ) : (
                          <span className="text-slate-400">Não</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditRule(rule)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRule(rule.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Criar / Editar Regra */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">
                {editingRule ? "Editar Regra" : "Nova Regra Automática"}
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Padrão de Texto (`match_pattern`)
                </label>
                <input
                  type="text"
                  required
                  value={matchPattern}
                  onChange={(e) => setMatchPattern(e.target.value)}
                  placeholder="Ex.: SHEIN PARIS, TRF MB WAY P/ CARLOS"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Nome Limpo (Opcional)
                </label>
                <input
                  type="text"
                  value={cleanDisplayName}
                  onChange={(e) => setCleanDisplayName(e.target.value)}
                  placeholder="Ex.: Shein, Carlos Silva"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Categoria
                  </label>
                  <select
                    value={targetCategoryId}
                    onChange={(e) => setTargetCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <option value="">Nenhuma</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">Meta</label>
                  <select
                    value={targetGoalId}
                    onChange={(e) => setTargetGoalId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <option value="">Nenhuma</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Natureza Alvo (Opcional)
                </label>
                <select
                  value={targetNature}
                  onChange={(e) =>
                    setTargetNature(e.target.value as "" | TransactionNature)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="">Deteção Automática</option>
                  <option value="EXPENSE">Saída (EXPENSE)</option>
                  <option value="INCOME">Entrada (INCOME)</option>
                  <option value="CARD_PAYMENT">Pag. Cartão (CARD_PAYMENT)</option>
                  <option value="GOAL_DEPOSIT">Aporte Meta (GOAL_DEPOSIT)</option>
                  <option value="GOAL_WITHDRAWAL">Resgate Meta (GOAL_WITHDRAWAL)</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <span>Marcar como Despesa Fixa / Recorrente</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium dark:border-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Guardar Regra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
