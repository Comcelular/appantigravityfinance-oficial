"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type GlobalSourceFilter = "ALL" | "BANK" | "CARD";
export type TemporalFilterMode = "all" | "month" | "custom";

export interface GlobalFilterState {
  source: GlobalSourceFilter;
  periodMode: TemporalFilterMode;
  month: string; // Formato YYYY-MM
  startDate: string; // Formato YYYY-MM-DD
  endDate: string; // Formato YYYY-MM-DD
}

interface GlobalFilterContextValue extends GlobalFilterState {
  setSource: (source: GlobalSourceFilter) => void;
  setMonthFilter: (month: string) => void;
  setAllPeriods: () => void;
  setCustomRange: (startDate: string, endDate: string) => void;
  resetFilters: () => void;
  buildHrefWithFilters: (targetPath: string) => string;
  monthOptions: Array<{ value: string; label: string }>;
  activePeriodLabel: string;
}

const DEFAULT_MONTH = (() => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
})();

const STORAGE_KEY = "finance_app_global_filters_v1";
const FILTER_STORE_EVENT = "finance-global-filters-change";

const PT_MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function formatMonthLabel(ym: string): string {
  const match = ym.match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const monthName = PT_MONTHS[monthIndex] ?? match[2];
  return `${monthName} ${year}`;
}

function generateMonthOptions(): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  const now = new Date();
  // Gera últimos 18 meses + mês atual + próximos 2 meses
  for (let offset = 2; offset >= -18; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    options.push({ value, label: formatMonthLabel(value) });
  }
  return options;
}

function isValidSource(value: string | null): value is GlobalSourceFilter {
  return value === "ALL" || value === "BANK" || value === "CARD";
}

function isValidMonth(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}$/.test(value));
}

function isValidDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function parseStateFromParams(params: URLSearchParams): GlobalFilterState | null {
  const srcParam = params.get("source");
  const periodParam = params.get("period");
  const monthParam = params.get("month");
  const fromParam = params.get("from");
  const toParam = params.get("to");

  const hasAnyParam =
    srcParam !== null ||
    periodParam !== null ||
    monthParam !== null ||
    fromParam !== null ||
    toParam !== null;

  if (!hasAnyParam) return null;

  const source: GlobalSourceFilter = isValidSource(srcParam) ? srcParam : "ALL";

  if (periodParam === "custom" || isValidDate(fromParam) || isValidDate(toParam)) {
    return {
      source,
      periodMode: "custom",
      month: DEFAULT_MONTH,
      startDate: isValidDate(fromParam) ? fromParam : "",
      endDate: isValidDate(toParam) ? toParam : "",
    };
  }

  if (periodParam === "all") {
    return {
      source,
      periodMode: "all",
      month: DEFAULT_MONTH,
      startDate: "",
      endDate: "",
    };
  }

  if (isValidMonth(monthParam)) {
    return {
      source,
      periodMode: "month",
      month: monthParam,
      startDate: "",
      endDate: "",
    };
  }

  return {
    source,
    periodMode: "all",
    month: DEFAULT_MONTH,
    startDate: "",
    endDate: "",
  };
}

function buildSearchParamsFromState(state: GlobalFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.source !== "ALL") {
    params.set("source", state.source);
  }
  if (state.periodMode === "month") {
    params.set("period", "month");
    params.set("month", state.month);
  } else if (state.periodMode === "custom") {
    params.set("period", "custom");
    if (state.startDate) params.set("from", state.startDate);
    if (state.endDate) params.set("to", state.endDate);
  } else {
    params.set("period", "all");
  }
  return params;
}

const DEFAULT_STATE: GlobalFilterState = {
  source: "ALL",
  periodMode: "all",
  month: DEFAULT_MONTH,
  startDate: "",
  endDate: "",
};

function subscribeFilterStore(callback: () => void) {
  window.addEventListener(FILTER_STORE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(FILTER_STORE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readStoredFilterRaw(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

const GlobalFilterContext = createContext<GlobalFilterContextValue | undefined>(
  undefined
);

export function GlobalFilterProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const storedRaw = useSyncExternalStore(
    subscribeFilterStore,
    readStoredFilterRaw,
    () => null
  );

  const state = useMemo<GlobalFilterState>(() => {
    const fromUrl = parseStateFromParams(
      new URLSearchParams(searchParams.toString())
    );
    if (fromUrl) return fromUrl;

    if (storedRaw) {
      try {
        const parsed = JSON.parse(storedRaw) as GlobalFilterState;
        if (parsed && isValidSource(parsed.source)) {
          return parsed;
        }
      } catch {
        // Ignora JSON inválido no sessionStorage
      }
    }

    return DEFAULT_STATE;
  }, [searchParams, storedRaw]);

  const applyState = useCallback(
    (next: GlobalFilterState) => {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(FILTER_STORE_EVENT));
      } catch {
        // Ignora caso sessionStorage esteja indisponível
      }
      const nextParams = buildSearchParamsFromState(next);
      const query = nextParams.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const setSource = useCallback(
    (source: GlobalSourceFilter) => {
      applyState({ ...state, source });
    },
    [applyState, state]
  );

  const setMonthFilter = useCallback(
    (month: string) => {
      applyState({
        ...state,
        periodMode: "month",
        month: isValidMonth(month) ? month : DEFAULT_MONTH,
        startDate: "",
        endDate: "",
      });
    },
    [applyState, state]
  );

  const setAllPeriods = useCallback(() => {
    applyState({
      ...state,
      periodMode: "all",
      startDate: "",
      endDate: "",
    });
  }, [applyState, state]);

  const setCustomRange = useCallback(
    (startDate: string, endDate: string) => {
      applyState({
        ...state,
        periodMode: "custom",
        startDate,
        endDate,
      });
    },
    [applyState, state]
  );

  const resetFilters = useCallback(() => {
    applyState(DEFAULT_STATE);
  }, [applyState]);

  const buildHrefWithFilters = useCallback(
    (targetPath: string) => {
      const params = buildSearchParamsFromState(state);
      const query = params.toString();
      return query ? `${targetPath}?${query}` : targetPath;
    },
    [state]
  );

  const monthOptions = useMemo(() => generateMonthOptions(), []);

  const activePeriodLabel = useMemo(() => {
    if (state.periodMode === "all") return "Todos os períodos";
    if (state.periodMode === "month") return formatMonthLabel(state.month);
    if (state.startDate && state.endDate) {
      return `${state.startDate} até ${state.endDate}`;
    }
    if (state.startDate) return `Desde ${state.startDate}`;
    if (state.endDate) return `Até ${state.endDate}`;
    return "Intervalo personalizado";
  }, [state]);

  const value = useMemo<GlobalFilterContextValue>(
    () => ({
      ...state,
      setSource,
      setMonthFilter,
      setAllPeriods,
      setCustomRange,
      resetFilters,
      buildHrefWithFilters,
      monthOptions,
      activePeriodLabel,
    }),
    [
      state,
      setSource,
      setMonthFilter,
      setAllPeriods,
      setCustomRange,
      resetFilters,
      buildHrefWithFilters,
      monthOptions,
      activePeriodLabel,
    ]
  );

  return (
    <GlobalFilterContext.Provider value={value}>
      {children}
    </GlobalFilterContext.Provider>
  );
}

export function useGlobalFilters(): GlobalFilterContextValue {
  const ctx = useContext(GlobalFilterContext);
  if (!ctx) {
    throw new Error(
      "useGlobalFilters deve ser usado dentro de um GlobalFilterProvider."
    );
  }
  return ctx;
}
