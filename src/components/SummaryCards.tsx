import { formatCurrency } from "@/lib/utils";
import { ArrowDownRight, ArrowUpRight, FileSpreadsheet, Layers, Wallet } from "lucide-react";

interface SummaryCardsProps {
  totalBalanceCents: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  totalTransactions: number;
  totalFiles: number;
}

export function SummaryCards({
  totalBalanceCents,
  totalIncomeCents,
  totalExpenseCents,
  totalTransactions,
  totalFiles,
}: SummaryCardsProps) {
  const isPositive = totalBalanceCents >= 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* Saldo Líquido */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            Saldo Líquido
          </span>
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              isPositive ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
            }`}
          >
            <Wallet className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <h3
            className={`text-2xl font-bold tracking-tight ${
              isPositive ? "text-slate-900" : "text-rose-600"
            }`}
          >
            {formatCurrency(totalBalanceCents)}
          </h3>
          <p className="mt-1 text-xs text-slate-400">Total acumulado de transações</p>
        </div>
      </div>

      {/* Total Entradas */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            Entradas / Receitas
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <ArrowUpRight className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <h3 className="text-2xl font-bold tracking-tight text-emerald-600">
            {formatCurrency(totalIncomeCents)}
          </h3>
          <p className="mt-1 text-xs text-slate-400">Total positivo importado</p>
        </div>
      </div>

      {/* Total Despesas */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            Saídas / Despesas
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
            <ArrowDownRight className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <h3 className="text-2xl font-bold tracking-tight text-rose-600">
            {formatCurrency(totalExpenseCents)}
          </h3>
          <p className="mt-1 text-xs text-slate-400">Total negativo importado</p>
        </div>
      </div>

      {/* Ficheiros e Transações */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            Volume de Dados
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Layers className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <h3 className="text-2xl font-bold tracking-tight text-slate-900">
            {totalTransactions}{" "}
            <span className="text-sm font-normal text-slate-500">linhas</span>
          </h3>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{totalFiles} ficheiro(s) no histórico</span>
          </div>
        </div>
      </div>
    </div>
  );
}
