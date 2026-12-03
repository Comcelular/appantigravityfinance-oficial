"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Edit2,
  Loader2,
  Plus,
  Repeat,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { deleteCategory, upsertCategory } from "@/app/actions/categories";
import { CATEGORY_ICONS, DynamicIcon } from "@/components/icons/CategoryIcon";
import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { filterTransactionsByBounds, getPeriodBounds } from "@/lib/filters";
import { cn, formatCurrency } from "@/lib/utils";
import type { Category, CategoryType, Transaction } from "@/types/database";

interface CategoriesClientProps {
  categories: Category[];
  transactions: Transaction[];
}

const COLOR_PRESETS = [
  "#10B981",
  "#3B82F6",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#64748B",
];

export function CategoriesClient({
  categories,
  transactions,
}: CategoriesClientProps) {
  const { source, periodMode, month, startDate, endDate, activePeriodLabel } =
    useGlobalFilters();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("tag");
  const [color, setColor] = useState("#10B981");
  const [type, setType] = useState<CategoryType>("EXPENSE");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const bounds = useMemo(
    () => getPeriodBounds({ periodMode, month, startDate, endDate }),
    [periodMode, month, startDate, endDate]
  );

  const periodTransactions = useMemo(
    () =>
      filterTransactionsByBounds(
        transactions,
        source,
        bounds.startDate,
        bounds.endDate,
        { applyUnifiedCardExclusion: true }
      ),
    [transactions, source, bounds.startDate, bounds.endDate]
  );

  const categoryStats = useMemo(() => {
    const map = new Map<
      string,
      { spent: number; income: number; fixedCommitted: number; count: number }
    >();

    for (const tx of periodTransactions) {
      if (!tx.category_id) continue;
      const entry = map.get(tx.category_id) ?? {
        spent: 0,
        income: 0,
        fixedCommitted: 0,
        count: 0,
      };
      const val = Number(tx.amount);
      if (tx.nature === "EXPENSE") {
        entry.spent += val;
        if (tx.is_recurring) entry.fixedCommitted += val;
      } else if (tx.nature === "INCOME") {
        entry.income += val;
      }
      entry.count++;
      map.set(tx.category_id, entry);
    }

    return map;
  }, [periodTransactions]);

  const openCreateModal = () => {
    setEditingCat(null);
    setName("");
    setIcon("tag");
    setColor("#10B981");
    setType("EXPENSE");
    setBudgetLimit("");
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setIcon(cat.icon || "tag");
    setColor(cat.color || "#10B981");
    setType(cat.type);
    setBudgetLimit(
      cat.monthly_budget_limit !== null ? String(cat.monthly_budget_limit) : ""
    );
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedLimit = budgetLimit.trim()
      ? parseFloat(budgetLimit.replace(",", "."))
      : null;

    startTransition(async () => {
      const res = await upsertCategory({
        id: editingCat?.id,
        name,
        icon,
        color,
        type,
        monthlyBudgetLimit:
          parsedLimit !== null && !isNaN(parsedLimit) ? parsedLimit : null,
      });

      if (res.success) {
        setIsModalOpen(false);
      } else {
        setErrorMsg(res.error || "Erro ao guardar categoria.");
      }
    });
  };

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const res = await deleteCategory(id);
      setConfirmDeleteId(null);
      if (!res.success) {
        setErrorMsg(res.error || "Erro ao apagar categoria.");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Categorias</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Orçamentos mensais, teto de gastos e alertas a 80% &bull; {activePeriodLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-600 dark:bg-[#34D399] dark:text-zinc-950"
        >
          <Plus className="h-4 w-4" />
          Nova Categoria
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-zinc-800 dark:bg-[#121215]">
          <Tags className="mb-3 h-10 w-10 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm font-medium">Nenhuma categoria criada ainda</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Cria categorias com teto mensal para acompanhar os teus limites de gastos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {categories.map((cat) => {
            const stats = categoryStats.get(cat.id) ?? {
              spent: 0,
              income: 0,
              fixedCommitted: 0,
              count: 0,
            };
            const limit =
              cat.monthly_budget_limit !== null
                ? Number(cat.monthly_budget_limit)
                : null;
            const pct =
              limit && limit > 0
                ? Math.round((stats.spent / limit) * 100)
                : 0;

            const isExceeded = limit !== null && limit > 0 && pct >= 100;
            const isWarning = limit !== null && limit > 0 && pct >= 80 && pct < 100;

            const barColor = isExceeded
              ? "#EF4444"
              : isWarning
              ? "#F59E0B"
              : cat.color || "#10B981";

            return (
              <div
                key={cat.id}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-all dark:bg-[#121215]",
                  isExceeded
                    ? "border-red-300 dark:border-red-900/60"
                    : isWarning
                    ? "border-amber-300 dark:border-amber-800/60"
                    : "border-slate-200 dark:border-zinc-800"
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                        style={{ backgroundColor: cat.color || "#10B981" }}
                      >
                        <DynamicIcon name={cat.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">{cat.name}</h3>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {cat.type === "EXPENSE"
                            ? "Despesa"
                            : cat.type === "INCOME"
                            ? "Receita"
                            : "Mista"}{" "}
                          &bull; {stats.count} mov.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(cat)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
                        title="Editar categoria"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === cat.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(cat.id)}
                          disabled={isPending}
                          className="rounded-lg bg-[#EF4444] px-2 py-1 text-[10px] font-semibold text-white"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/30"
                          title="Apagar categoria"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Valores */}
                  <div className="mt-4 flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Total gasto no período
                      </p>
                      <p
                        className={cn(
                          "text-xl font-bold tabular-nums",
                          isExceeded
                            ? "text-[#EF4444] dark:text-[#F87171]"
                            : isWarning
                            ? "text-[#F59E0B]"
                            : "text-slate-900 dark:text-zinc-100"
                        )}
                      >
                        {formatCurrency(stats.spent)}
                      </p>
                    </div>
                    {limit !== null && (
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Teto Mensal
                        </p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatCurrency(limit)}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Barra de Progresso */}
                  {limit !== null && limit > 0 ? (
                    <div className="mt-3 space-y-1.5">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            isExceeded
                              ? "text-[#EF4444] dark:text-[#F87171]"
                              : isWarning
                              ? "text-[#F59E0B]"
                              : "text-slate-600 dark:text-zinc-300"
                          )}
                        >
                          {pct}% utilizado
                        </span>
                        {(isWarning || isExceeded) && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              isExceeded
                                ? "bg-red-50 text-[#EF4444] dark:bg-red-500/10 dark:text-[#F87171]"
                                : "bg-amber-50 text-[#F59E0B] dark:bg-amber-500/10"
                            )}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {isExceeded ? "Limite ultrapassado" : "Alerta 80%+"}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-[11px] text-slate-400 dark:text-zinc-500">
                      Sem teto mensal definido
                    </p>
                  )}
                </div>

                {/* Despesas Fixas Comprometidas */}
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                    <Repeat className="h-3.5 w-3.5 text-[#F59E0B]" />
                    Comprometido c/ fixas
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(stats.fixedCommitted)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Categoria */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">
                {editingCat ? "Editar Categoria" : "Nova Categoria"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {errorMsg && (
                <p className="rounded-lg bg-red-50 p-2.5 text-xs text-[#EF4444] dark:bg-red-950/30">
                  {errorMsg}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">Nome</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Supermercado, Habitação, Lazer"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CategoryType)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <option value="EXPENSE">Despesa</option>
                    <option value="INCOME">Receita</option>
                    <option value="BOTH">Ambos</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Teto Mensal (€)
                  </label>
                  <input
                    type="text"
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    placeholder="Ex.: 250,00"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Cor</label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setColor(preset)}
                      className={cn(
                        "h-7 w-7 rounded-full border-2 transition-transform",
                        color === preset
                          ? "scale-110 border-slate-900 dark:border-white"
                          : "border-transparent"
                      )}
                      style={{ backgroundColor: preset }}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Ícone</label>
                <div className="grid grid-cols-6 gap-2">
                  {CATEGORY_ICONS.map((item) => {
                    const Icon = item.icon;
                    const active = icon === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setIcon(item.id)}
                        title={item.label}
                        className={cn(
                          "flex h-9 items-center justify-center rounded-xl border transition-colors",
                          active
                            ? "border-[#10B981] bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]"
                            : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
                  {editingCat ? "Guardar Alterações" : "Criar Categoria"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
