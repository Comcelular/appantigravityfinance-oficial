"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Loader2,
  PiggyBank,
  Plus,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  createDashboardWidget,
  deleteDashboardWidget,
  updateDashboardWidgetChartType,
} from "@/app/actions/dashboard";
import { ChartCard, type ChartDataPoint } from "@/components/dashboard/ChartCard";
import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { computeFinancialTotals } from "@/lib/accounting";
import { filterTransactionsByBounds, getPeriodBounds } from "@/lib/filters";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type {
  Category,
  ChartType,
  DashboardWidget,
  Goal,
  Transaction,
} from "@/types/database";

interface DashboardClientProps {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  widgets: DashboardWidget[];
}

type FixedCardId =
  | "fixed-income"
  | "fixed-expenses"
  | "fixed-top-categories"
  | "fixed-recent-tx"
  | "fixed-goals"
  | "fixed-recurring-free";

const DEFAULT_FIXED_TYPES: Record<FixedCardId, ChartType> = {
  "fixed-income": "KPI",
  "fixed-expenses": "KPI",
  "fixed-top-categories": "LINE", // Padrão exigido: Gráfico de linha
  "fixed-recent-tx": "KPI",
  "fixed-goals": "KPI",
  "fixed-recurring-free": "KPI",
};

const CUSTOM_METRIC_OPTIONS = [
  { value: "EXPENSES_BY_CATEGORY", label: "Gastos por Categoria" },
  { value: "INCOME_VS_EXPENSE_DAILY", label: "Evolução Diária (Entradas vs Saídas)" },
  { value: "TOP_MERCHANTS", label: "Top Estabelecimentos (Maior Gasto)" },
  { value: "RECURRING_VS_VARIABLE", label: "Despesas Fixas vs Variáveis" },
  { value: "SOURCE_SPLIT", label: "Distribuição Banco vs Cartão" },
  { value: "GOALS_PROGRESS", label: "Progresso das Metas" },
] as const;

function calcVariationPct(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const FIXED_CHARTS_STORAGE_KEY = "finance_dashboard_fixed_charts_v1";
const FIXED_CHARTS_EVENT = "finance-dashboard-fixed-charts-change";

function subscribeFixedCharts(callback: () => void) {
  window.addEventListener(FIXED_CHARTS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(FIXED_CHARTS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readFixedChartsRaw(): string | null {
  try {
    return localStorage.getItem(FIXED_CHARTS_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function DashboardClient({
  transactions,
  categories,
  goals,
  widgets,
}: DashboardClientProps) {
  const { source, periodMode, month, startDate, endDate, activePeriodLabel } =
    useGlobalFilters();

  const fixedChartsRaw = useSyncExternalStore(
    subscribeFixedCharts,
    readFixedChartsRaw,
    () => null
  );

  const fixedChartTypes = useMemo<Record<FixedCardId, ChartType>>(() => {
    if (!fixedChartsRaw) return DEFAULT_FIXED_TYPES;
    try {
      return { ...DEFAULT_FIXED_TYPES, ...JSON.parse(fixedChartsRaw) };
    } catch {
      return DEFAULT_FIXED_TYPES;
    }
  }, [fixedChartsRaw]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newMetric, setNewMetric] = useState<string>("EXPENSES_BY_CATEGORY");
  const [newChartType, setNewChartType] = useState<ChartType>("BAR");
  const [modalError, setModalError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const setFixedType = (id: FixedCardId, next: ChartType) => {
    const updated = { ...fixedChartTypes, [id]: next };
    try {
      localStorage.setItem(FIXED_CHARTS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(FIXED_CHARTS_EVENT));
    } catch {
      // Ignora
    }
  };

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const bounds = useMemo(
    () => getPeriodBounds({ periodMode, month, startDate, endDate }),
    [periodMode, month, startDate, endDate]
  );

  const currentTransactions = useMemo(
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

  const previousTransactions = useMemo(() => {
    if (!bounds.prevStartDate && !bounds.prevEndDate) return [];
    return filterTransactionsByBounds(
      transactions,
      source,
      bounds.prevStartDate,
      bounds.prevEndDate,
      { applyUnifiedCardExclusion: true }
    );
  }, [transactions, source, bounds.prevStartDate, bounds.prevEndDate]);

  const currentTotals = useMemo(
    () => computeFinancialTotals(currentTransactions, source),
    [currentTransactions, source]
  );

  const previousTotals = useMemo(
    () => computeFinancialTotals(previousTransactions, source),
    [previousTransactions, source]
  );

  const incomeVariation = useMemo(
    () =>
      bounds.prevStartDate
        ? calcVariationPct(currentTotals.income, previousTotals.income)
        : null,
    [bounds.prevStartDate, currentTotals.income, previousTotals.income]
  );

  const expenseVariation = useMemo(
    () =>
      bounds.prevStartDate
        ? calcVariationPct(currentTotals.expenses, previousTotals.expenses)
        : null,
    [bounds.prevStartDate, currentTotals.expenses, previousTotals.expenses]
  );

  // Séries diárias para cards de Entradas e Saídas
  const { incomeDailySeries, expenseDailySeries, combinedDailySeries } = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>();
    const ordered = [...currentTransactions].sort((a, b) =>
      a.posting_date.localeCompare(b.posting_date)
    );

    for (const tx of ordered) {
      if (tx.nature !== "INCOME" && tx.nature !== "EXPENSE") continue;
      const day = tx.posting_date.slice(5); // MM-DD
      const entry = map.get(day) ?? { income: 0, expense: 0 };
      if (tx.nature === "INCOME") entry.income += Number(tx.amount);
      if (tx.nature === "EXPENSE") entry.expense += Number(tx.amount);
      map.set(day, entry);
    }

    const inc: ChartDataPoint[] = [];
    const exp: ChartDataPoint[] = [];
    const comb: ChartDataPoint[] = [];

    for (const [day, vals] of map.entries()) {
      const rInc = Math.round(vals.income * 100) / 100;
      const rExp = Math.round(vals.expense * 100) / 100;
      if (rInc > 0) inc.push({ name: day, value: rInc, color: "#10B981" });
      if (rExp > 0) exp.push({ name: day, value: rExp, color: "#EF4444" });
      comb.push({ name: day, value: rInc, secondaryValue: rExp });
    }

    return {
      incomeDailySeries: inc,
      expenseDailySeries: exp,
      combinedDailySeries: comb,
    };
  }, [currentTransactions]);

  // Ranking Top 6 Categorias (Maior Gasto)
  const topCategoriesData = useMemo<ChartDataPoint[]>(() => {
    const totalsByCategory = new Map<
      string,
      { name: string; value: number; color: string }
    >();

    for (const tx of currentTransactions) {
      if (tx.nature !== "EXPENSE") continue;
      const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
      const key = cat?.id ?? "uncategorized";
      const current = totalsByCategory.get(key) ?? {
        name: cat?.name ?? "Sem Categoria",
        value: 0,
        color: cat?.color ?? "#64748B",
      };
      current.value += Number(tx.amount);
      totalsByCategory.set(key, current);
    }

    return Array.from(totalsByCategory.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)
      .map((item) => ({
        name: item.name,
        value: Math.round(item.value * 100) / 100,
        color: item.color,
      }));
  }, [currentTransactions, categoryMap]);

  // Últimas 5 transações
  const recentFive = useMemo(
    () => currentTransactions.slice(0, 5),
    [currentTransactions]
  );

  const recentChartData = useMemo<ChartDataPoint[]>(
    () =>
      recentFive.map((tx) => ({
        name: tx.clean_merchant.slice(0, 14),
        value: Math.round(Number(tx.amount) * 100) / 100,
        color: tx.nature === "INCOME" ? "#10B981" : "#EF4444",
      })),
    [recentFive]
  );

  // Metas
  const goalsChartData = useMemo<ChartDataPoint[]>(
    () =>
      goals.map((g) => ({
        name: g.name,
        value: Math.round(Number(g.current_amount) * 100) / 100,
        secondaryValue: Math.round(Number(g.target_amount) * 100) / 100,
        color: g.color || "#10B981",
      })),
    [goals]
  );

  // Previsão de Despesas Fixas & Saldo Livre Real
  const recurringStats = useMemo(() => {
    const paidFixed = currentTransactions
      .filter((tx) => tx.nature === "EXPENSE" && tx.is_recurring)
      .reduce((acc, tx) => acc + Number(tx.amount), 0);

    // Base de recorrências conhecidas pelo utilizador (último valor de cada estabelecimento recorrente)
    const recurringBaselineMap = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.nature !== "EXPENSE" || !tx.is_recurring) continue;
      if (source !== "ALL" && tx.source_type !== source) continue;
      const key = tx.clean_merchant.toLowerCase();
      if (!recurringBaselineMap.has(key)) {
        recurringBaselineMap.set(key, Number(tx.amount));
      }
    }

    const baselineTotal = Array.from(recurringBaselineMap.values()).reduce(
      (a, b) => a + b,
      0
    );
    const expectedFixed = Math.max(paidFixed, baselineTotal);
    const pendingFixed = Math.max(0, expectedFixed - paidFixed);
    const realFreeBalance = currentTotals.netBalance - pendingFixed;

    return {
      expectedFixed: Math.round(expectedFixed * 100) / 100,
      paidFixed: Math.round(paidFixed * 100) / 100,
      pendingFixed: Math.round(pendingFixed * 100) / 100,
      realFreeBalance: Math.round(realFreeBalance * 100) / 100,
    };
  }, [currentTransactions, transactions, source, currentTotals.netBalance]);

  const recurringChartData = useMemo<ChartDataPoint[]>(
    () => [
      { name: "Fixas Pagas", value: recurringStats.paidFixed, color: "#10B981" },
      { name: "Fixas Pendentes", value: recurringStats.pendingFixed, color: "#F59E0B" },
      {
        name: "Saldo Livre",
        value: Math.max(0, recurringStats.realFreeBalance),
        color: "#3B82F6",
      },
    ],
    [recurringStats]
  );

  const getCustomWidgetData = (metricType: string): ChartDataPoint[] => {
    switch (metricType) {
      case "EXPENSES_BY_CATEGORY":
        return topCategoriesData;
      case "INCOME_VS_EXPENSE_DAILY":
        return combinedDailySeries;
      case "TOP_MERCHANTS": {
        const merchantTotals = new Map<string, number>();
        for (const tx of currentTransactions) {
          if (tx.nature !== "EXPENSE") continue;
          merchantTotals.set(
            tx.clean_merchant,
            (merchantTotals.get(tx.clean_merchant) ?? 0) + Number(tx.amount)
          );
        }
        return Array.from(merchantTotals.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([name, val]) => ({
            name: name.slice(0, 16),
            value: Math.round(val * 100) / 100,
          }));
      }
      case "RECURRING_VS_VARIABLE": {
        let fixed = 0;
        let variable = 0;
        for (const tx of currentTransactions) {
          if (tx.nature !== "EXPENSE") continue;
          if (tx.is_recurring) fixed += Number(tx.amount);
          else variable += Number(tx.amount);
        }
        return [
          { name: "Fixas", value: Math.round(fixed * 100) / 100, color: "#F59E0B" },
          { name: "Variáveis", value: Math.round(variable * 100) / 100, color: "#EF4444" },
        ];
      }
      case "SOURCE_SPLIT": {
        let bank = 0;
        let card = 0;
        for (const tx of currentTransactions) {
          if (tx.nature !== "EXPENSE") continue;
          if (tx.source_type === "BANK") bank += Number(tx.amount);
          else card += Number(tx.amount);
        }
        return [
          { name: "Banco", value: Math.round(bank * 100) / 100, color: "#10B981" },
          { name: "Cartão", value: Math.round(card * 100) / 100, color: "#3B82F6" },
        ];
      }
      case "GOALS_PROGRESS":
        return goalsChartData;
      default:
        return topCategoriesData;
    }
  };

  const handleCreateWidget = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    startTransition(async () => {
      const res = await createDashboardWidget({
        title: newTitle,
        metricType: newMetric,
        chartType: newChartType,
      });
      if (res.success) {
        setNewTitle("");
        setIsModalOpen(false);
      } else {
        setModalError(res.error || "Erro ao criar card.");
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Visão analítica consolidada &bull; Período: <strong>{activePeriodLabel}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-600 dark:bg-[#34D399] dark:text-zinc-950 dark:hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4" />
          <span>+ Criar Novo Card</span>
        </button>
      </div>

      {/* Grelha Principal dos 6 Cards Fixos */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {/* 1. Total de Entradas */}
        <ChartCard
          title="Total de Entradas"
          subtitle="Receitas reais (exclui resgates de metas)"
          chartType={fixedChartTypes["fixed-income"]}
          onChangeChartType={(next) => setFixedType("fixed-income", next)}
          data={incomeDailySeries}
          accentColor="#10B981"
          primaryLabel="Entradas"
          kpiContent={
            <div className="flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold tracking-tight tabular-nums text-[#10B981] dark:text-[#34D399]">
                  {formatCurrency(currentTotals.income)}
                </span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]">
                  <ArrowUpRight className="h-5 w-5" />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
                <span className="text-slate-500 dark:text-zinc-400">
                  vs. período anterior
                </span>
                {incomeVariation !== null ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-semibold tabular-nums",
                      incomeVariation >= 0
                        ? "text-[#10B981] dark:text-[#34D399]"
                        : "text-[#EF4444] dark:text-[#F87171]"
                    )}
                  >
                    {incomeVariation >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    {incomeVariation >= 0 ? `+${incomeVariation}%` : `${incomeVariation}%`}
                  </span>
                ) : (
                  <span className="text-slate-400 dark:text-zinc-500">N/D</span>
                )}
              </div>
            </div>
          }
        />

        {/* 2. Total de Saídas */}
        <ChartCard
          title="Total de Saídas"
          subtitle="Despesas reais (exclui aportes e faturas duplicadas)"
          chartType={fixedChartTypes["fixed-expenses"]}
          onChangeChartType={(next) => setFixedType("fixed-expenses", next)}
          data={expenseDailySeries}
          accentColor="#EF4444"
          primaryLabel="Saídas"
          kpiContent={
            <div className="flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold tracking-tight tabular-nums text-[#EF4444] dark:text-[#F87171]">
                  {formatCurrency(currentTotals.expenses)}
                </span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#EF4444] dark:bg-red-500/10 dark:text-[#F87171]">
                  <ArrowDownRight className="h-5 w-5" />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
                <span className="text-slate-500 dark:text-zinc-400">
                  vs. período anterior
                </span>
                {expenseVariation !== null ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-semibold tabular-nums",
                      expenseVariation <= 0
                        ? "text-[#10B981] dark:text-[#34D399]"
                        : "text-[#EF4444] dark:text-[#F87171]"
                    )}
                  >
                    {expenseVariation > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    {expenseVariation >= 0 ? `+${expenseVariation}%` : `${expenseVariation}%`}
                  </span>
                ) : (
                  <span className="text-slate-400 dark:text-zinc-500">N/D</span>
                )}
              </div>
            </div>
          }
        />

        {/* 6. Previsão de Despesas Fixas & Saldo Livre Real */}
        <ChartCard
          title="Despesas Fixas & Saldo Livre Real"
          subtitle="Previsão recorrente vs. já pago no período"
          chartType={fixedChartTypes["fixed-recurring-free"]}
          onChangeChartType={(next) => setFixedType("fixed-recurring-free", next)}
          data={recurringChartData}
          accentColor="#F59E0B"
          primaryLabel="Montante"
          kpiContent={
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Saldo Livre Real
                  </p>
                  <p
                    className={cn(
                      "text-2xl font-bold tabular-nums",
                      recurringStats.realFreeBalance >= 0
                        ? "text-[#10B981] dark:text-[#34D399]"
                        : "text-[#EF4444] dark:text-[#F87171]"
                    )}
                  >
                    {formatCurrency(recurringStats.realFreeBalance)}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B] dark:bg-amber-500/10">
                  <CalendarClock className="h-5 w-5" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
                <div>
                  <p className="text-slate-500 dark:text-zinc-400">Fixas Previstas</p>
                  <p className="font-semibold tabular-nums">
                    {formatCurrency(recurringStats.expectedFixed)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-zinc-400">Já Pago / Pendente</p>
                  <p className="font-semibold tabular-nums">
                    <span className="text-[#10B981] dark:text-[#34D399]">
                      {formatCurrency(recurringStats.paidFixed)}
                    </span>{" "}
                    <span className="text-slate-400">/</span>{" "}
                    <span className="text-[#F59E0B]">
                      {formatCurrency(recurringStats.pendingFixed)}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          }
        />

        {/* 3. Ranking Top 6 Categorias (Padrão: Gráfico de Linha) */}
        <ChartCard
          title="Top 6 Categorias (Maior Gasto)"
          subtitle="Nome e valor exato por categoria"
          chartType={fixedChartTypes["fixed-top-categories"]}
          onChangeChartType={(next) => setFixedType("fixed-top-categories", next)}
          data={topCategoriesData}
          accentColor="#EF4444"
          primaryLabel="Gasto"
          className="lg:col-span-2"
          kpiContent={
            topCategoriesData.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Sem despesas categorizadas no período.
              </p>
            ) : (
              <div className="space-y-2.5">
                {topCategoriesData.map((cat, idx) => (
                  <div
                    key={cat.name}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-4 font-mono text-slate-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.color || "#10B981" }}
                      />
                      <span className="font-medium">{cat.name}</span>
                    </div>
                    <span className="font-semibold tabular-nums text-[#EF4444] dark:text-[#F87171]">
                      {formatCurrency(cat.value)}
                    </span>
                  </div>
                ))}
              </div>
            )
          }
        />

        {/* 4. Últimas 5 Transações */}
        <ChartCard
          title="Últimas 5 Transações"
          subtitle="Movimentos recentes na visão selecionada"
          chartType={fixedChartTypes["fixed-recent-tx"]}
          onChangeChartType={(next) => setFixedType("fixed-recent-tx", next)}
          data={recentChartData}
          accentColor="#3B82F6"
          primaryLabel="Montante"
          kpiContent={
            recentFive.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Sem transações para este filtro.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                {recentFive.map((tx) => {
                  const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                  const isPositive =
                    tx.nature === "INCOME" || tx.nature === "GOAL_WITHDRAWAL";
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{tx.clean_merchant}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                          <span className="tabular-nums">
                            {formatDate(tx.posting_date)}
                          </span>
                          <span>&bull;</span>
                          <span className="inline-flex items-center gap-1">
                            {tx.source_type === "BANK" ? (
                              <Landmark className="h-3 w-3" />
                            ) : (
                              <CreditCard className="h-3 w-3" />
                            )}
                            {tx.source_type === "BANK" ? "Banco" : "Cartão"}
                          </span>
                          {cat && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium dark:bg-zinc-800">
                              {cat.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "whitespace-nowrap font-semibold tabular-nums",
                          isPositive
                            ? "text-[#10B981] dark:text-[#34D399]"
                            : "text-[#EF4444] dark:text-[#F87171]"
                        )}
                      >
                        {isPositive ? "+" : "-"}
                        {formatCurrency(Number(tx.amount))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )
          }
        />

        {/* 5. Resumo de Metas */}
        <ChartCard
          title="Resumo de Metas"
          subtitle="Valor guardado, pretendido e quanto falta"
          chartType={fixedChartTypes["fixed-goals"]}
          onChangeChartType={(next) => setFixedType("fixed-goals", next)}
          data={goalsChartData}
          accentColor="#10B981"
          primaryLabel="Guardado"
          secondaryLabel="Pretendido"
          className="lg:col-span-2 xl:col-span-3"
          kpiContent={
            goals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <PiggyBank className="mb-2 h-8 w-8 text-slate-300 dark:text-zinc-600" />
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Ainda não tens metas criadas. Adiciona uma meta em /metas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {goals.map((goal) => {
                  const target = Number(goal.target_amount);
                  const saved = Number(goal.current_amount);
                  const remaining = Math.max(0, target - saved);
                  const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;

                  return (
                    <div
                      key={goal.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{goal.name}</span>
                        <span className="tabular-nums text-[#10B981] dark:text-[#34D399]">
                          {pct}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: goal.color || "#10B981",
                          }}
                        />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        <span>
                          Guardado: <strong className="text-slate-800 dark:text-zinc-200">{formatCurrency(saved)}</strong>
                        </span>
                        <span>
                          Falta: <strong className="text-slate-800 dark:text-zinc-200">{formatCurrency(remaining)}</strong>
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums dark:text-zinc-500">
                        Objetivo: {formatCurrency(target)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )
          }
        />

        {/* Widgets Personalizados do Utilizador (dashboard_widgets) */}
        {widgets.map((widget) => {
          const data = getCustomWidgetData(widget.metric_type);
          const totalSum = data.reduce((acc, item) => acc + item.value, 0);

          return (
            <ChartCard
              key={widget.id}
              title={widget.title}
              subtitle={
                CUSTOM_METRIC_OPTIONS.find((m) => m.value === widget.metric_type)
                  ?.label ?? widget.metric_type
              }
              chartType={widget.chart_type}
              onChangeChartType={(next) => {
                startTransition(async () => {
                  await updateDashboardWidgetChartType(widget.id, next);
                });
              }}
              onDelete={() => {
                startTransition(async () => {
                  await deleteDashboardWidget(widget.id);
                });
              }}
              data={data}
              primaryLabel="Valor"
              secondaryLabel="Comparação"
              kpiContent={
                data.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Sem dados para esta métrica.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-2xl font-bold tabular-nums">
                      {formatCurrency(totalSum)}
                    </p>
                    <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-zinc-800">
                      {data.slice(0, 5).map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="truncate text-slate-600 dark:text-zinc-300">
                            {item.name}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(item.value)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              }
            />
          );
        })}
      </div>

      {/* Nota informativa se estiver na visão Tudo com pagamentos de cartão neutralizados */}
      {source === "ALL" && currentTotals.cardPaymentsExcluded > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 dark:border-zinc-800 dark:bg-[#121215] dark:text-zinc-400">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            Visão unificada &ldquo;Tudo&rdquo;:{" "}
            <strong className="tabular-nums text-slate-800 dark:text-zinc-200">
              {formatCurrency(currentTotals.cardPaymentsExcluded)}
            </strong>{" "}
            em pagamentos de fatura de cartão (`CARD_PAYMENT`) foram neutralizados para evitar duplicidade.
          </span>
        </div>
      )}

      {/* Modal: + Criar Novo Card */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">Criar Novo Card</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWidget} className="mt-4 space-y-4">
              {modalError && (
                <p className="rounded-lg bg-red-50 p-2.5 text-xs text-[#EF4444] dark:bg-red-950/40">
                  {modalError}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Título do Card
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex.: Gastos por Estabelecimento"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Métrica</label>
                <select
                  value={newMetric}
                  onChange={(e) => setNewMetric(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {CUSTOM_METRIC_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Visualização Inicial
                </label>
                <select
                  value={newChartType}
                  onChange={(e) => setNewChartType(e.target.value as ChartType)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="LINE">Gráfico de Linha</option>
                  <option value="BAR">Gráfico de Barras</option>
                  <option value="PIE">Gráfico de Rosca/Pizza</option>
                  <option value="AREA">Gráfico de Área</option>
                  <option value="KPI">Card Numérico/Lista</option>
                </select>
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
                  Criar Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
