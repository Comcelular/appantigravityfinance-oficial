"use client";

import { useState } from "react";
import { deleteImportedFile } from "@/app/actions/finance";
import { ImportedFile } from "@/types/database.types";
import { formatBytes, formatDate } from "@/lib/utils";
import { FileSpreadsheet, Trash2, CheckCircle2, Clock, AlertTriangle, Loader2 } from "lucide-react";

interface FileHistoryProps {
  files: ImportedFile[];
}

export function FileHistory({ files }: FileHistoryProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDelete = async (id: string, name: string) => {
    if (
      !confirm(
        `Tem a certeza que deseja eliminar o ficheiro "${name}" e todas as suas transações importadas?`
      )
    ) {
      return;
    }

    setDeletingId(id);
    setErrorMsg(null);

    const res = await deleteImportedFile(id);
    setDeletingId(null);

    if (!res.success) {
      setErrorMsg(res.error || "Erro ao eliminar o ficheiro.");
    }
  };

  const getStatusBadge = (status: ImportedFile["status"]) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3 w-3" /> Concluído
          </span>
        );
      case "processing":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
            <Clock className="h-3 w-3" /> A Processar
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
            <AlertTriangle className="h-3 w-3" /> Erro
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Histórico de Ficheiros</h2>
          <p className="text-xs text-slate-500">
            Ficheiros CSV enviados e guardados no bucket 'csv-imports'.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {files.length} {files.length === 1 ? "ficheiro" : "ficheiros"}
        </span>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {files.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-10 text-center">
          <FileSpreadsheet className="h-10 w-10 text-slate-300 mb-2" />
          <p className="text-sm font-medium text-slate-600">Nenhum ficheiro importado ainda</p>
          <p className="text-xs text-slate-400">Envia o teu primeiro CSV na área de upload acima.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="px-3.5 py-2.5 font-medium">Ficheiro</th>
                <th className="px-3.5 py-2.5 font-medium">Data de Envio</th>
                <th className="px-3.5 py-2.5 font-medium">Tamanho</th>
                <th className="px-3.5 py-2.5 font-medium">Linhas</th>
                <th className="px-3.5 py-2.5 font-medium">Estado</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {files.map((file) => (
                <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-3.5 py-3 font-medium text-slate-800">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="truncate max-w-[200px]" title={file.file_name}>
                        {file.file_name}
                      </span>
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-slate-500">
                    {formatDate(file.created_at)}
                  </td>
                  <td className="px-3.5 py-3 text-slate-500">
                    {formatBytes(file.file_size)}
                  </td>
                  <td className="px-3.5 py-3 font-semibold text-slate-700">
                    {file.rows_imported}
                  </td>
                  <td className="px-3.5 py-3">
                    {getStatusBadge(file.status)}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <button
                      onClick={() => handleDelete(file.id, file.file_name)}
                      disabled={deletingId === file.id}
                      title="Eliminar ficheiro e transações associadas"
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none transition-colors disabled:opacity-50"
                    >
                      {deletingId === file.id ? (
                        <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
