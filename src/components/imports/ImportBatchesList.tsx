"use client";

import { useState } from "react";
import {
  AlertCircle,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Trash2,
} from "lucide-react";
import { deleteImportBatch } from "@/app/actions/imports";
import { formatDate } from "@/lib/utils";
import type { ImportBatch } from "@/types/database";

interface ImportBatchesListProps {
  batches: ImportBatch[];
}

export function ImportBatchesList({ batches }: ImportBatchesListProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirmDelete = async (batchId: string) => {
    setDeletingId(batchId);
    setErrorMsg(null);

    const res = await deleteImportBatch(batchId);
    setDeletingId(null);
    setConfirmingId(null);

    if (!res.success) {
      setErrorMsg(res.error || "Erro ao excluir o ficheiro importado.");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Histórico de Ficheiros Importados</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Excluir um ficheiro apaga em cascata todas as transações associadas a esse lote.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
          {batches.length} {batches.length === 1 ? "lote" : "lotes"}
        </span>
      </div>

      {errorMsg && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30 dark:text-[#F87171]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {batches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-zinc-800">
          <FileSpreadsheet className="mb-2 h-10 w-10 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
            Nenhum ficheiro importado ainda
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-zinc-500">
            Carrega acima um extrato CSV ou XLSX para iniciar o histórico.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-zinc-800">
            <thead>
              <tr className="bg-slate-50 text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
                <th className="px-3.5 py-2.5 font-medium">Nome do Ficheiro</th>
                <th className="px-3.5 py-2.5 font-medium">Tipo</th>
                <th className="px-3.5 py-2.5 font-medium">Período Coberto</th>
                <th className="px-3.5 py-2.5 font-medium">Data de Importação</th>
                <th className="px-3.5 py-2.5 text-right font-medium">Movimentos</th>
                <th className="px-3.5 py-2.5 text-right font-medium">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {batches.map((batch) => {
                const isConfirming = confirmingId === batch.id;
                const isDeleting = deletingId === batch.id;
                const periodLabel =
                  batch.period_start && batch.period_end
                    ? `${formatDate(batch.period_start)} – ${formatDate(batch.period_end)}`
                    : "-";

                return (
                  <tr
                    key={batch.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-3.5 py-3 font-medium">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#10B981] dark:text-[#34D399]" />
                        <span className="max-w-[220px] truncate" title={batch.file_name}>
                          {batch.file_name}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3">
                      {batch.source_type === "BANK" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                          <Landmark className="h-3 w-3 text-[#10B981] dark:text-[#34D399]" />
                          Banco
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                          <CreditCard className="h-3 w-3 text-amber-500" />
                          Cartão
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3 tabular-nums text-slate-600 dark:text-zinc-300">
                      {periodLabel}
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3 tabular-nums text-slate-500 dark:text-zinc-400">
                      {formatDate(batch.created_at)}
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3 text-right tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {batch.total_imported}
                      </span>
                      {batch.total_duplicates_skipped > 0 && (
                        <span className="ml-1.5 text-[11px] text-slate-400 dark:text-zinc-500">
                          ({batch.total_duplicates_skipped} dup.)
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3 text-right">
                      {isConfirming ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(batch.id)}
                            disabled={isDeleting}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#EF4444] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-600 disabled:opacity-60"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Confirmar"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            disabled={isDeleting}
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingId(batch.id)}
                          title="Excluir ficheiro e transações associadas"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-[#EF4444] dark:text-zinc-400 dark:hover:bg-red-950/30 dark:hover:text-[#F87171]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Excluir Ficheiro</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
