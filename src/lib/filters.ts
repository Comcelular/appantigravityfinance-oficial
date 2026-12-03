import type { GlobalFilterState } from "@/components/providers/GlobalFilterProvider";
import { isVisibleInView } from "@/lib/accounting";
import type { Transaction } from "@/types/database";

export interface PeriodBounds {
  startDate: string | null;
  endDate: string | null;
  prevStartDate: string | null;
  prevEndDate: string | null;
  label: string;
}

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getPeriodBounds(filter: Pick<GlobalFilterState, "periodMode" | "month" | "startDate" | "endDate">): PeriodBounds {
  if (filter.periodMode === "month" && /^\d{4}-\d{2}$/.test(filter.month)) {
    const [yearStr, monthStr] = filter.month.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr); // 1..12
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);

    const prevStart = new Date(year, month - 2, 1);
    const prevEnd = new Date(year, month - 1, 0);

    return {
      startDate: toISODate(start),
      endDate: toISODate(end),
      prevStartDate: toISODate(prevStart),
      prevEndDate: toISODate(prevEnd),
      label: filter.month,
    };
  }

  if (filter.periodMode === "custom") {
    const startStr = filter.startDate || null;
    const endStr = filter.endDate || null;

    let prevStartDate: string | null = null;
    let prevEndDate: string | null = null;

    if (startStr && endStr) {
      const start = new Date(`${startStr}T00:00:00`);
      const end = new Date(`${endStr}T00:00:00`);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end >= start) {
        const diffDays = Math.max(
          1,
          Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
        );
        const prevEnd = new Date(start);
        prevEnd.setDate(prevEnd.getDate() - 1);
        const prevStart = new Date(prevEnd);
        prevStart.setDate(prevStart.getDate() - (diffDays - 1));
        prevStartDate = toISODate(prevStart);
        prevEndDate = toISODate(prevEnd);
      }
    }

    return {
      startDate: startStr,
      endDate: endStr,
      prevStartDate,
      prevEndDate,
      label: "Personalizado",
    };
  }

  return {
    startDate: null,
    endDate: null,
    prevStartDate: null,
    prevEndDate: null,
    label: "Todos",
  };
}

export function filterTransactionsByBounds(
  transactions: Transaction[],
  source: GlobalFilterState["source"],
  startDate: string | null,
  endDate: string | null,
  options?: { applyUnifiedCardExclusion?: boolean }
): Transaction[] {
  const applyExclusion = options?.applyUnifiedCardExclusion ?? true;

  return transactions.filter((tx) => {
    if (applyExclusion && !isVisibleInView(tx, source)) {
      return false;
    }
    if (!applyExclusion && source !== "ALL" && tx.source_type !== source) {
      return false;
    }
    if (startDate && tx.posting_date < startDate) {
      return false;
    }
    if (endDate && tx.posting_date > endDate) {
      return false;
    }
    return true;
  });
}
