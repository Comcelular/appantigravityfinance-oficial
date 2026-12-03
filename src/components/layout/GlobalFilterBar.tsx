"use client";

import { Calendar, CreditCard, Landmark, Layers, RotateCcw } from "lucide-react";
import {
  useGlobalFilters,
  type GlobalSourceFilter,
} from "@/components/providers/GlobalFilterProvider";
import { cn } from "@/lib/utils";

const SOURCE_OPTIONS: Array<{
  value: GlobalSourceFilter;
  label: string;
  icon: typeof Layers;
}> = [
  { value: "ALL", label: "Tudo", icon: Layers },
  { value: "BANK", label: "Banco", icon: Landmark },
  { value: "CARD", label: "Cartão de Crédito", icon: CreditCard },
];

export function GlobalFilterBar() {
  const {
    source,
    periodMode,
    month,
    startDate,
    endDate,
    monthOptions,
    activePeriodLabel,
    setSource,
    setMonthFilter,
    setAllPeriods,
    setCustomRange,
    resetFilters,
  } = useGlobalFilters();

  const isFiltered = source !== "ALL" || periodMode !== "all";

  const handlePeriodSelectChange = (value: string) => {
    if (value === "all") {
      setAllPeriods();
    } else if (value === "custom") {
      setCustomRange(startDate, endDate);
    } else {
      setMonthFilter(value);
    }
  };

  const selectValue =
    periodMode === "all"
      ? "all"
      : periodMode === "custom"
      ? "custom"
      : month;

  return (
    <section
      aria-label="Barra de filtros global"
      className="border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-[#121215]/95"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Seletor de Origem */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
            {SOURCE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isActive = source === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSource(option.value)}
                  className={cn(
                    "inline-flex min-h-[38px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                    isActive
                      ? "bg-white text-slate-900 shadow-sm dark:bg-[#121215] dark:text-zinc-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isActive
                        ? "text-[#10B981] dark:text-[#34D399]"
                        : "text-slate-400 dark:text-zinc-500"
                    )}
                  />
                  <span className="whitespace-nowrap">{option.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filtro Temporal */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex flex-1 sm:flex-initial items-center">
              <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-zinc-500" />
              <select
                aria-label="Selecionar período"
                value={selectValue}
                onChange={(e) => handlePeriodSelectChange(e.target.value)}
                className="min-h-[40px] w-full sm:w-52 appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-xs font-medium text-slate-800 transition-colors focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-[#34D399] dark:focus:bg-[#121215]"
              >
                <option value="all">Todos os períodos</option>
                <option value="custom">Intervalo personalizado</option>
                <optgroup label="Mês / Ano">
                  {monthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {isFiltered && (
              <button
                type="button"
                onClick={resetFilters}
                title="Limpar filtros globais"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Limpar</span>
              </button>
            )}
          </div>
        </div>

        {/* Intervalo Personalizado + Resumo */}
        {periodMode === "custom" && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <label
                htmlFor="global-filter-start"
                className="text-[11px] font-medium text-slate-500 dark:text-zinc-400"
              >
                Data Início
              </label>
              <input
                id="global-filter-start"
                type="date"
                value={startDate}
                onChange={(e) => setCustomRange(e.target.value, endDate)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-[#10B981] focus:outline-none dark:border-zinc-700 dark:bg-[#121215] dark:text-zinc-100"
              />
            </div>

            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <label
                htmlFor="global-filter-end"
                className="text-[11px] font-medium text-slate-500 dark:text-zinc-400"
              >
                Data Fim
              </label>
              <input
                id="global-filter-end"
                type="date"
                value={endDate}
                onChange={(e) => setCustomRange(startDate, e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-[#10B981] focus:outline-none dark:border-zinc-700 dark:bg-[#121215] dark:text-zinc-100"
              />
            </div>

            <span className="ml-auto text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Ativo: <strong className="text-slate-700 dark:text-zinc-200">{activePeriodLabel}</strong>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
