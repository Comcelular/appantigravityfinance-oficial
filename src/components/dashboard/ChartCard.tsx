"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AreaChart as AreaChartIcon,
  BarChart3,
  Hash,
  LineChart as LineChartIcon,
  MoreVertical,
  PieChart as PieChartIcon,
  Trash2,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import type { ChartType } from "@/types/database";

export interface ChartDataPoint {
  name: string;
  value: number;
  secondaryValue?: number;
  color?: string;
}

const CHART_COLORS = [
  "#10B981",
  "#3B82F6",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#06B6D4",
  "#EC4899",
];

const CHART_OPTIONS: Array<{
  type: ChartType;
  label: string;
  icon: typeof LineChartIcon;
}> = [
  { type: "LINE", label: "Gráfico de Linha", icon: LineChartIcon },
  { type: "BAR", label: "Gráfico de Barras", icon: BarChart3 },
  { type: "PIE", label: "Gráfico de Rosca/Pizza", icon: PieChartIcon },
  { type: "AREA", label: "Gráfico de Área", icon: AreaChartIcon },
  { type: "KPI", label: "Card Numérico/Lista", icon: Hash },
];

const emptySubscribe = () => () => {};

interface ChartCardProps {
  title: string;
  subtitle?: string;
  chartType: ChartType;
  onChangeChartType: (next: ChartType) => void;
  data: ChartDataPoint[];
  accentColor?: string;
  kpiContent: ReactNode;
  onDelete?: () => void;
  className?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
}

export function ChartCard({
  title,
  subtitle,
  chartType,
  onChangeChartType,
  data,
  accentColor = "#10B981",
  kpiContent,
  onDelete,
  className,
  primaryLabel = "Valor",
  secondaryLabel = "Comparação",
}: ChartCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const hasChartData = data.length > 0;
  const hasSecondary = data.some((d) => typeof d.secondaryValue === "number");

  const renderChart = () => {
    if (!mounted) {
      return (
        <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400 dark:bg-zinc-900/50">
          A carregar gráfico...
        </div>
      );
    }

    if (!hasChartData) {
      return (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-zinc-800 dark:text-zinc-500">
          Sem dados no período selecionado
        </div>
      );
    }

    if (chartType === "LINE") {
      return (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(val) => `€${Number(val)}`}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value ?? 0)),
                  String(name),
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  fontSize: "12px",
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                name={primaryLabel}
                stroke={accentColor}
                strokeWidth={2.5}
                dot={{ r: 4, fill: accentColor }}
                activeDot={{ r: 6 }}
              />
              {hasSecondary && (
                <Line
                  type="monotone"
                  dataKey="secondaryValue"
                  name={secondaryLabel}
                  stroke="#EF4444"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (chartType === "BAR") {
      return (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(val) => `€${Number(val)}`}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value ?? 0)),
                  String(name),
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="value" name={primaryLabel} radius={[6, 6, 0, 0]}>
                {data.map((entry, idx) => (
                  <Cell
                    key={`${entry.name}-${idx}`}
                    fill={
                      entry.color ||
                      (hasSecondary ? accentColor : CHART_COLORS[idx % CHART_COLORS.length])
                    }
                  />
                ))}
              </Bar>
              {hasSecondary && (
                <Bar
                  dataKey="secondaryValue"
                  name={secondaryLabel}
                  fill="#EF4444"
                  radius={[6, 6, 0, 0]}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (chartType === "AREA") {
      return (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(val) => `€${Number(val)}`}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value ?? 0)),
                  String(name),
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                name={primaryLabel}
                stroke={accentColor}
                fill={accentColor}
                fillOpacity={0.18}
                strokeWidth={2}
              />
              {hasSecondary && (
                <Area
                  type="monotone"
                  dataKey="secondaryValue"
                  name={secondaryLabel}
                  stroke="#EF4444"
                  fill="#EF4444"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );
    }

    // PIE (Rosca/Pizza)
    return (
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={78}
              paddingAngle={3}
            >
              {data.map((entry, idx) => (
                <Cell
                  key={`${entry.name}-${idx}`}
                  fill={entry.color || CHART_COLORS[idx % CHART_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [
                formatCurrency(Number(value ?? 0)),
                String(name),
              ]}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  };

  return (
    <div
      className={cn(
        "relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm dark:border-zinc-800 dark:bg-[#121215]",
        className
      )}
    >
      {/* Header do Card + Alternador de Gráfico */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-zinc-100">
            {title}
          </h3>
          {subtitle && (
            <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
              {subtitle}
            </p>
          )}
        </div>

        <div className="relative flex items-center gap-1">
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Remover card personalizado"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/30 dark:hover:text-[#F87171]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`Alternar visualização de ${title}`}
            title="Alternar tipo de visualização"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-[#121215]">
                {CHART_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = chartType === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        onChangeChartType(opt.type);
                        setMenuOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                        active
                          ? "bg-emerald-50 text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]"
                          : "text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Conteúdo: KPI/Lista ou Recharts */}
      <div className="flex-1">
        {chartType === "KPI" ? kpiContent : renderChart()}
      </div>
    </div>
  );
}
