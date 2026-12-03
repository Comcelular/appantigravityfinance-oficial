"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CreditCard,
  Edit2,
  Filter,
  Landmark,
  Loader2,
  Repeat,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteTransaction,
  updateTransactionWithRule,
} from "@/app/actions/transactions";
import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { filterTransactionsByBounds, getPeriodBounds } from "@/lib/filters";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type {
  Category,
  Goal,
  Transaction,
  TransactionNature,
} from "@/types/database";

interface TransactionsClientProps {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
}

const NATURE_META: Record<
  TransactionNature,
  { label: string; badgeClass: string; sign: "+" | "-" | "~" }
> = {
  INCOME: {
    label: "Entrada",
    badgeClass:
      "bg-emerald-50 text-[#10B981] border-emerald-200 dark:bg-emerald-500/10 dark:text-[#34D399] dark:border-emerald-500/20",
    sign: "+",
  },
  EXPENSE: {
    label: "Saída",
    badgeClass:
      "bg-red-50 text-[#EF4444] border-red-200 dark:bg-red-500/10 dark:text-[#F87171] dark:border-red-500/20",
    sign: "-",
  },
  CARD_PAYMENT: {
    label: "Pag. Cartão",
    badgeClass:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    sign: "~",
  },
  GOAL_DEPOSIT: {
    label: "Aporte Meta",
    badgeClass:
      "bg-amber-50 text-[#F59E0B] border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/20",
    sign: "~",
  },
  GOAL_WITHDRAWAL: {
    label: "Resgate Meta",
    badgeClass:
      "bg-amber-50 text-[#F59E0B] border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/20",
    sign: "~",
  },
};

function suggestMatchPattern(rawDescription: string): string {
  const normalized = rawDescription.replace(/\s+/g, " ").trim();
  // Preserva "TRF MB WAY P/ NOME" ou "SHEIN PARIS", removendo códigos numéricos longos finais
  return normalized.replace(/\s+\d{4,}$/, "").trim() || normalized;
}

export function TransactionsClient({
  transactions,
  categories,
  goals,
}: TransactionsClientProps) {
  const { source, periodMode, month, startDate, endDate } = useGlobalFilters();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [natureFilter, setNatureFilter] = useState<"all" | TransactionNature>("all");
  const [recurringFilter, setRecurringFilter] = useState<
    "all" | "recurring" | "non_recurring"
  >("all");
  const [showCardPaymentsInAll, setShowCardPaymentsInAll] = useState(false);

  // Estado do Modal de Edição
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editMerchant, setEditMerchant] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editGoalId, setEditGoalId] = useState("");
  const [editNature, setEditNature] = useState<TransactionNature>("EXPENSE");
  const [editRecurring, setEditRecurring] = useState(false);
  const [editNotes, setEditNotes] = useState("");
  const [ruleScope, setRuleScope] = useState<"single" | "rule">("single");
  const [matchPattern, setMatchPattern] = useState("");
  const [applyRuleToExisting, setApplyRuleToExisting] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const goalMap = useMemo(
    () => new Map(goals.map((g) => [g.id, g])),
    [goals]
  );

  const bounds = useMemo(
    () => getPeriodBounds({ periodMode, month, startDate, endDate }),
    [periodMode, month, startDate, endDate]
  );

  const filteredTransactions = useMemo(() => {
    const base = filterTransactionsByBounds(
      transactions,
      source,
      bounds.startDate,
      bounds.endDate,
      { applyUnifiedCardExclusion: !showCardPaymentsInAll }
    );

    const q = search.trim().toLowerCase();

    return base.filter((tx) => {
      if (q) {
        const matchText =
          tx.clean_merchant.toLowerCase().includes(q) ||
          tx.raw_description.toLowerCase().includes(q) ||
          (tx.notes && tx.notes.toLowerCase().includes(q));
        if (!matchText) return false;
      }

      if (categoryFilter === "uncategorized") {
        if (tx.category_id !== null) return false;
      } else if (categoryFilter !== "all") {
        if (tx.category_id !== categoryFilter) return false;
      }

      if (natureFilter !== "all" && tx.nature !== natureFilter) {
        return false;
      }

      if (recurringFilter === "recurring" && !tx.is_recurring) return false;
      if (recurringFilter === "non_recurring" && tx.is_recurring) return false;

      return true;
    });
  }, [
    transactions,
    source,
    bounds.startDate,
    bounds.endDate,
    showCardPaymentsInAll,
    search,
    categoryFilter,
    natureFilter,
    recurringFilter,
  ]);

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setEditMerchant(tx.clean_merchant);
    setEditCategoryId(tx.category_id || "");
    setEditGoalId(tx.goal_id || "");
    setEditNature(tx.nature);
    setEditRecurring(tx.is_recurring);
    setEditNotes(tx.notes || "");
    setRuleScope("single");
    setMatchPattern(suggestMatchPattern(tx.raw_description));
    setApplyRuleToExisting(true);
    setActionError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;

    setActionError(null);
    startTransition(async () => {
      const res = await updateTransactionWithRule({
        transactionId: editingTx.id,
        cleanMerchant: editMerchant,
        categoryId: editCategoryId || null,
        goalId: editGoalId || null,
        nature: editNature,
        isRecurring: editRecurring,
        notes: editNotes || null,
        ruleScope,
        matchPattern: ruleScope === "rule" ? matchPattern : undefined,
        applyRuleToExisting: ruleScope === "rule" ? applyRuleToExisting : false,
      });

      if (res.success) {
        setEditingTx(null);
      } else {
        setActionError(res.error || "Erro ao guardar transação.");
      }
    });
  };

  const handleDelete = (id: string) => {
    setActionError(null);
    startTransition(async () => {
      const res = await deleteTransaction(id);
      setConfirmDeleteId(null);
      if (!res.success) {
        setActionError(res.error || "Erro ao apagar transação.");
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Transações</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Pesquisa instantânea, categorização inteligente e gestão de recorrências.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <span className="rounded-full bg-white px-3 py-1.5 font-semibold tabular-nums border border-slate-200 dark:border-zinc-800 dark:bg-[#121215]">
            {filteredTransactions.length}{" "}
            {filteredTransactions.length === 1 ? "movimento" : "movimentos"}
          </span>
        </div>
      </div>

      {/* Barra de Filtros da Página */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar estabelecimento, descrição ou notas..."
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>

          <div className="relative md:col-span-3">
            <Filter className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[40px] w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-6 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">Todas as categorias</option>
              <option value="uncategorized">Sem categoria</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={natureFilter}
              onChange={(e) =>
                setNatureFilter(e.target.value as "all" | TransactionNature)
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">Todos os tipos</option>
              <option value="EXPENSE">Saídas</option>
              <option value="INCOME">Entradas</option>
              <option value="CARD_PAYMENT">Pagamentos de Cartão</option>
              <option value="GOAL_DEPOSIT">Aportes em Metas</option>
              <option value="GOAL_WITHDRAWAL">Resgates de Metas</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={recurringFilter}
              onChange={(e) =>
                setRecurringFilter(
                  e.target.value as "all" | "recurring" | "non_recurring"
                )
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">Recorrência: Todas</option>
              <option value="recurring">Recorrentes</option>
              <option value="non_recurring">Pontuais</option>
            </select>
          </div>
        </div>

        {source === "ALL" && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
            <span className="text-slate-500 dark:text-zinc-400">
              Na visão &ldquo;Tudo&rdquo;, pagamentos da fatura (`CARD_PAYMENT`) são ocultados por defeito para evitar duplicar despesas.
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={showCardPaymentsInAll}
                onChange={(e) => setShowCardPaymentsInAll(e.target.checked)}
                className="h-4 w-4 rounded accent-[#10B981]"
              />
              <span>Mostrar pag. cartão</span>
            </label>
          </div>
        )}
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30">
          {actionError}
        </div>
      )}

      {/* Estado Vazio */}
      {filteredTransactions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-zinc-800 dark:bg-[#121215]">
          <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
            Nenhuma transação encontrada para os filtros atuais
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-zinc-500">
            Importa um extrato em /importacao ou ajusta os filtros acima.
          </p>
        </div>
      ) : (
        <>
          {/* Tabela Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block dark:border-zinc-800 dark:bg-[#121215]">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-zinc-800">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-4 py-3 font-medium">Estabelecimento</th>
                    <th className="px-4 py-3 font-medium">Categoria / Meta</th>
                    <th className="px-4 py-3 font-medium">Origem</th>
                    <th className="px-4 py-3 font-medium">Natureza</th>
                    <th className="px-4 py-3 text-right font-medium">Montante</th>
                    <th className="px-4 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {filteredTransactions.map((tx) => {
                    const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                    const goal = tx.goal_id ? goalMap.get(tx.goal_id) : null;
                    const meta = NATURE_META[tx.nature];

                    return (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-zinc-900/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-zinc-300">
                          {formatDate(tx.posting_date)}
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold">
                              {tx.clean_merchant}
                            </span>
                            {tx.is_recurring && (
                              <span
                                title="Despesa/Receita Recorrente"
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-[#F59E0B] dark:bg-amber-500/10"
                              >
                                <Repeat className="h-2.5 w-2.5" />
                                Recorrente
                              </span>
                            )}
                            {tx.notes && (
                              <span title={tx.notes} className="text-slate-400">
                                <StickyNote className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                          <p
                            className="truncate text-[11px] text-slate-400 dark:text-zinc-500"
                            title={tx.raw_description}
                          >
                            {tx.raw_description}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {cat ? (
                              <span
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium dark:border-zinc-700"
                              >
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: cat.color }}
                                />
                                {cat.name}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Sem categoria
                              </span>
                            )}
                            {goal && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]">
                                Meta: {goal.name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300">
                            {tx.source_type === "BANK" ? (
                              <Landmark className="h-3.5 w-3.5 text-[#10B981]" />
                            ) : (
                              <CreditCard className="h-3.5 w-3.5 text-amber-500" />
                            )}
                            {tx.source_type === "BANK" ? "Banco" : "Cartão"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              meta.badgeClass
                            )}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td
                          className={cn(
                            "whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums",
                            tx.nature === "INCOME"
                              ? "text-[#10B981] dark:text-[#34D399]"
                              : tx.nature === "EXPENSE"
                              ? "text-[#EF4444] dark:text-[#F87171]"
                              : "text-slate-600 dark:text-zinc-300"
                          )}
                        >
                          {meta.sign !== "~" ? meta.sign : ""}
                          {formatCurrency(Number(tx.amount))}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {confirmDeleteId === tx.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(tx.id)}
                                disabled={isPending}
                                className="rounded-lg bg-[#EF4444] px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Apagar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] dark:border-zinc-700"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(tx)}
                                title="Editar transação e regras"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-[#10B981] dark:hover:bg-emerald-500/10 dark:hover:text-[#34D399]"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(tx.id)}
                                title="Eliminar transação"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/30 dark:hover:text-[#F87171]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards Mobile */}
          <div className="space-y-3 md:hidden">
            {filteredTransactions.map((tx) => {
              const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
              const meta = NATURE_META[tx.nature];

              return (
                <div
                  key={tx.id}
                  onClick={() => openEditModal(tx)}
                  className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-xs active:scale-[0.99] dark:border-zinc-800 dark:bg-[#121215]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {tx.clean_merchant}
                      </p>
                      <p className="truncate text-[11px] text-slate-400 dark:text-zinc-500">
                        {formatDate(tx.posting_date)} &bull;{" "}
                        {tx.source_type === "BANK" ? "Banco" : "Cartão"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "whitespace-nowrap text-sm font-bold tabular-nums",
                        tx.nature === "INCOME"
                          ? "text-[#10B981] dark:text-[#34D399]"
                          : tx.nature === "EXPENSE"
                          ? "text-[#EF4444] dark:text-[#F87171]"
                          : "text-slate-600 dark:text-zinc-300"
                      )}
                    >
                      {meta.sign !== "~" ? meta.sign : ""}
                      {formatCurrency(Number(tx.amount))}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
                        meta.badgeClass
                      )}
                    >
                      {meta.label}
                    </span>
                    {cat && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-medium dark:border-zinc-700">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                    )}
                    {tx.is_recurring && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-[#F59E0B] dark:bg-amber-500/10">
                        <Repeat className="h-2.5 w-2.5" />
                        Recorrente
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal de Edição Completa + Regra Automática */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <div>
                <h3 className="text-base font-semibold">Editar Transação</h3>
                <p className="truncate text-[11px] text-slate-400">
                  Original: {editingTx.raw_description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Nome de Exibição do Estabelecimento
                </label>
                <input
                  type="text"
                  required
                  value={editMerchant}
                  onChange={(e) => setEditMerchant(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Categoria</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <option value="">Sem categoria</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">Natureza</label>
                  <select
                    value={editNature}
                    onChange={(e) =>
                      setEditNature(e.target.value as TransactionNature)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <option value="EXPENSE">Saída (Despesa)</option>
                    <option value="INCOME">Entrada (Receita)</option>
                    <option value="CARD_PAYMENT">Pagamento de Cartão</option>
                    <option value="GOAL_DEPOSIT">Aporte em Meta</option>
                    <option value="GOAL_WITHDRAWAL">Resgate de Meta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Meta / Caixa Associada (Opcional)
                </label>
                <select
                  value={editGoalId}
                  onChange={(e) => setEditGoalId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="">Nenhuma meta vinculada</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900/60">
                <input
                  type="checkbox"
                  checked={editRecurring}
                  onChange={(e) => setEditRecurring(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <Repeat className="h-4 w-4 text-[#F59E0B]" />
                <span>Marcar como Despesa / Receita Recorrente (Fixa)</span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Notas / Observações
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Observações livres sobre este movimento..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              {/* Opções de Escopo da Regra */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                  Como aplicar esta alteração?
                </p>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 hover:bg-white dark:hover:bg-zinc-800">
                  <input
                    type="radio"
                    name="ruleScope"
                    checked={ruleScope === "single"}
                    onChange={() => setRuleScope("single")}
                    className="mt-0.5 accent-[#10B981]"
                  />
                  <div className="text-xs">
                    <p className="font-medium">Alterar apenas esta transação</p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Edição pontual sem criar regra para futuras importações.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 hover:bg-white dark:hover:bg-zinc-800">
                  <input
                    type="radio"
                    name="ruleScope"
                    checked={ruleScope === "rule"}
                    onChange={() => setRuleScope("rule")}
                    className="mt-0.5 accent-[#10B981]"
                  />
                  <div className="text-xs">
                    <p className="font-medium">
                      Criar/Atualizar regra automática para este estabelecimento
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Guarda o padrão em `merchant_rules` para futuras importações.
                    </p>
                  </div>
                </label>

                {ruleScope === "rule" && (
                  <div className="mt-2 space-y-2 border-t border-slate-200 pt-2.5 dark:border-zinc-800">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                        Padrão de texto a reconhecer (ex: SHEIN PARIS, TRF MB WAY P/ CARLOS)
                      </label>
                      <input
                        type="text"
                        required
                        value={matchPattern}
                        onChange={(e) => setMatchPattern(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-[#121215]"
                      />
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={applyRuleToExisting}
                        onChange={(e) => setApplyRuleToExisting(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#10B981]"
                      />
                      <span>
                        Aplicar também a outras transações existentes com este padrão
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Guardar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
