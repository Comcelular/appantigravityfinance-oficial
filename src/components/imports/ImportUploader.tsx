"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Loader2,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  importStatementFile,
  previewImportStatement,
  type ImportPreviewResult,
} from "@/app/actions/imports";
import type { SourceSelection } from "@/lib/bank-parser";
import { cn, formatBytes, formatCurrency, formatDate } from "@/lib/utils";
import type { TransactionNature } from "@/types/database";

const NATURE_BADGES: Record<
  TransactionNature,
  { label: string; className: string }
> = {
  INCOME: {
    label: "Entrada",
    className:
      "bg-emerald-50 text-[#10B981] border-emerald-200 dark:bg-emerald-500/10 dark:text-[#34D399] dark:border-emerald-500/20",
  },
  EXPENSE: {
    label: "Saída",
    className:
      "bg-red-50 text-[#EF4444] border-red-200 dark:bg-red-500/10 dark:text-[#F87171] dark:border-red-500/20",
  },
  CARD_PAYMENT: {
    label: "Pag. Cartão (Neutro)",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
  GOAL_DEPOSIT: {
    label: "Reforço Meta",
    className:
      "bg-amber-50 text-[#F59E0B] border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/20",
  },
  GOAL_WITHDRAWAL: {
    label: "Resgate Meta",
    className:
      "bg-amber-50 text-[#F59E0B] border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/20",
  },
};

export function ImportUploader() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceSelection, setSourceSelection] = useState<SourceSelection>("AUTO");
  const [isDragging, setIsDragging] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewResult["data"] | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const runPreview = async (file: File, source: SourceSelection) => {
    setIsPreviewing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreview(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("sourceType", source);

    const res = await previewImportStatement(formData);
    setIsPreviewing(false);

    if (res.success && res.data) {
      setPreview(res.data);
    } else {
      setErrorMsg(res.error || "Não foi possível analisar o ficheiro.");
    }
  };

  const handleSelectFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith(".csv") &&
      !lower.endsWith(".xlsx") &&
      !lower.endsWith(".xls")
    ) {
      setErrorMsg("Formato inválido. Seleciona um ficheiro .csv ou .xlsx.");
      return;
    }

    setSelectedFile(file);
    void runPreview(file, sourceSelection);
  };

  const handleSourceChange = (nextSource: SourceSelection) => {
    setSourceSelection(nextSource);
    if (selectedFile) {
      void runPreview(selectedFile, nextSource);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreview(null);
    setErrorMsg(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) return;

    setIsImporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("sourceType", sourceSelection);

    const res = await importStatementFile(formData);
    setIsImporting(false);

    if (res.success && res.data) {
      setSuccessMsg(`${res.data.batch.file_name}: ${res.data.message}`);
      handleReset();
    } else {
      setErrorMsg(res.error || "Erro ao importar ficheiro.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#121215]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold">Carregar Extrato Bancário</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Suporte nativo a Millennium BCP (UTF-16LE / `;` / limpeza automática de cabeçalho e rodapé) e CSV/XLSX genéricos.
            </p>
          </div>

          {/* Seletor de Origem */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
            {(
              [
                { value: "AUTO", label: "Autodetetar", icon: Sparkles },
                { value: "BANK", label: "Banco", icon: Landmark },
                { value: "CARD", label: "Cartão", icon: CreditCard },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = sourceSelection === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSourceChange(opt.value)}
                  disabled={isImporting || isPreviewing}
                  className={cn(
                    "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all",
                    active
                      ? "bg-white text-slate-900 shadow-xs dark:bg-[#121215] dark:text-zinc-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5",
                      active ? "text-[#10B981] dark:text-[#34D399]" : "text-slate-400"
                    )}
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Zona Drag & Drop */}
        <div
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleSelectFile(e.dataTransfer.files[0]);
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all",
            isDragging
              ? "border-[#10B981] bg-emerald-50/50 dark:border-[#34D399] dark:bg-emerald-500/5"
              : "border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleSelectFile(e.target.files[0]);
              }
            }}
            className="hidden"
          />

          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#10B981] dark:bg-emerald-500/15 dark:text-[#34D399]">
            {isPreviewing ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <UploadCloud className="h-6 w-6" />
            )}
          </div>

          <p className="text-sm font-medium">
            {isPreviewing
              ? "A descodificar e analisar movimentos..."
              : "Arrasta e solta o extrato (.csv ou .xlsx) aqui"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            ou clica para selecionar no computador (máx. 10 MB)
          </p>
        </div>

        {/* Mensagens de erro ou sucesso */}
        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30 dark:text-[#F87171]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-[#10B981] dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-[#34D399]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
        )}

        {/* Pré-visualização antes da confirmação */}
        {preview && selectedFile && (
          <div className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#10B981] dark:bg-emerald-500/15 dark:text-[#34D399]">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{preview.fileName}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatBytes(preview.fileSize)} &bull; {preview.fileFormat} ({preview.encodingUsed}) &bull; Origem:{" "}
                    <strong>
                      {preview.detectedSourceType === "BANK"
                        ? "Banco (Conta à Ordem)"
                        : "Cartão de Crédito"}
                    </strong>
                    {preview.periodStart && preview.periodEnd && (
                      <>
                        {" "}
                        &bull; {formatDate(preview.periodStart)} a{" "}
                        {formatDate(preview.periodEnd)}
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isImporting}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-[#121215] dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={isImporting}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-600 disabled:opacity-60 dark:bg-[#34D399] dark:text-zinc-950 dark:hover:bg-emerald-300"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      A importar...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Confirmar Importação ({preview.newCount} novas)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Resumo Contábil & Deduplicação */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Novas</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10B981] dark:text-[#34D399]">
                  {preview.newCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Duplicados</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-600 dark:text-zinc-300">
                  {preview.duplicateCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Entradas</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10B981] dark:text-[#34D399]">
                  {preview.summaryByNature.INCOME}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Saídas</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#EF4444] dark:text-[#F87171]">
                  {preview.summaryByNature.EXPENSE}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Pag. Cartão</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">
                  {preview.summaryByNature.CARD_PAYMENT}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#121215]">
                <p className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  <PiggyBank className="h-3 w-3 text-[#F59E0B]" />
                  Metas / Caixas
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#F59E0B]">
                  {preview.summaryByNature.GOAL_DEPOSIT +
                    preview.summaryByNature.GOAL_WITHDRAWAL}
                </p>
              </div>
            </div>

            {/* Tabela de amostra */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#121215]">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-zinc-800">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
                    <th className="px-3 py-2 font-medium">Data</th>
                    <th className="px-3 py-2 font-medium">Estabelecimento / Descrição</th>
                    <th className="px-3 py-2 font-medium">Natureza</th>
                    <th className="px-3 py-2 text-right font-medium">Montante</th>
                    <th className="px-3 py-2 text-center font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {preview.sampleRows.map((row, idx) => {
                    const badge = NATURE_BADGES[row.nature];
                    return (
                      <tr
                        key={`${row.posting_date}-${idx}`}
                        className={cn(
                          row.isDuplicate && "opacity-55 bg-slate-50/70 dark:bg-zinc-900/40"
                        )}
                      >
                        <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-slate-600 dark:text-zinc-300">
                          {formatDate(row.posting_date)}
                        </td>
                        <td className="max-w-xs px-3 py-2">
                          <p className="truncate font-medium">{row.clean_merchant}</p>
                          <p
                            className="truncate text-[11px] text-slate-400 dark:text-zinc-500"
                            title={row.raw_description}
                          >
                            {row.raw_description}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              badge.className
                            )}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                          {formatCurrency(row.amount)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-center">
                          {row.isDuplicate ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                              Duplicado
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#10B981] dark:bg-emerald-500/10 dark:text-[#34D399]">
                              Novo
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {preview.totalParsed > preview.sampleRows.length && (
                <div className="border-t border-slate-100 px-3 py-2 text-center text-[11px] text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                  A mostrar {preview.sampleRows.length} de {preview.totalParsed} movimentos detetados.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
