"use client";

import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { Filter } from "lucide-react";

const SOURCE_LABELS = {
  ALL: "Tudo (Banco + Cartão)",
  BANK: "Banco",
  CARD: "Cartão de Crédito",
} as const;

export function FilterContextBadge() {
  const { source, activePeriodLabel } = useGlobalFilters();

  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-xs dark:border-zinc-800 dark:bg-[#121215] dark:text-zinc-300">
      <Filter className="h-3.5 w-3.5 text-[#10B981] dark:text-[#34D399]" />
      <span>
        Origem: <strong className="text-slate-900 dark:text-zinc-100">{SOURCE_LABELS[source]}</strong>
      </span>
      <span className="text-slate-300 dark:text-zinc-700">&bull;</span>
      <span>
        Período: <strong className="text-slate-900 dark:text-zinc-100">{activePeriodLabel}</strong>
      </span>
    </div>
  );
}
