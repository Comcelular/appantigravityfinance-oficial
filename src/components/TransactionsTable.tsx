"use client";

import { useState, useMemo } from "react";
import { Transaction } from "@/types/database.types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { updateTransaction, deleteTransaction } from "@/app/actions/finance";
import {
  Search,
  Filter,
  Edit2,
  Trash2,
  Code2,
  X,
  Check,
  Loader2,
  ArrowUpDown,
  Tag,
} from "lucide-react";

interface TransactionsTableProps {
  transactions: Transaction[];
}

export function TransactionsTable({ transactions }: TransactionsTableProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [inspectingRaw, setInspectingRaw] = useState<Transaction | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Formulário de edição
  const [editDate, setEditDate] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState("");

  // Categorias únicas existentes para o filtro
  const categories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      if (tx.category) set.add(tx.category);
    });
    return Array.from(set).sort();
  }, [transactions]);

  // Transações filtradas
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchSearch =
        search === "" ||
        tx.description.toLowerCase().includes(search.toLowerCase()) ||
        (tx.category && tx.category.toLowerCase().includes(search.toLowerCase()));

      const matchCategory =
        selectedCategory === "all" || tx.category === selectedCategory;

      return matchSearch && matchCategory;
    });
  }, [transactions, search, selectedCategory]);

  const handleStartEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setEditDate(tx.transaction_date);
    setEditDesc(tx.description);
    setEditAmount((tx.amount_cents / 100).toFixed(2));
    setEditCategory(tx.category || "Sem Categoria");
    setErrorMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;

    setIsUpdating(true);
    setErrorMsg(null);

    const amountFloat = parseFloat(editAmount.replace(",", "."));
    const amountCents = isNaN(amountFloat) ? 0 : Math.round(amountFloat * 100);

    const res = await updateTransaction(editingTx.id, {
      transaction_date: editDate,
      description: editDesc,
      amount_cents: amountCents,
      category: editCategory,
    });

    setIsUpdating(false);

    if (res.success) {
      setEditingTx(null);
    } else {
      setErrorMsg(res.error || "Erro ao guardar alterações.");
    }
  };

  const handleDelete = async (id: string, desc: string) => {
    if (!confirm(`Tens a certeza que desejas eliminar a transação "${desc}"?`)) {
      return;
    }

    setDeletingId(id);
    setErrorMsg(null);

    const res = await deleteTransaction(id);
    setDeletingId(null);

    if (!res.success) {
      setErrorMsg(res.error || "Erro ao eliminar transação.");
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Transações Registadas</h2>
          <p className="text-xs text-slate-500">
            Lista de transações importadas. Podes pesquisar, filtrar, editar ou eliminar linhas.
          </p>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar descrição..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="relative w-full sm:w-48">
            <Filter className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-7 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      {filteredTransactions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-12 text-center">
          <Tag className="h-10 w-10 text-slate-300 mb-2" />
          <p className="text-sm font-medium text-slate-600">
            {transactions.length === 0
              ? "Nenhuma transação disponível"
              : "Nenhum resultado para a pesquisa selecionada"}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {transactions.length === 0
              ? "Importa um ficheiro CSV acima para visualizar as linhas."
              : "Tenta ajustar os filtros de pesquisa ou categoria."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="px-3.5 py-2.5 font-medium">Data</th>
                <th className="px-3.5 py-2.5 font-medium">Descrição</th>
                <th className="px-3.5 py-2.5 font-medium">Categoria</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Montante</th>
                <th className="px-3.5 py-2.5 font-medium text-center">Dados Originais</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.map((tx) => {
                const isPositive = tx.amount_cents >= 0;
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="whitespace-nowrap px-3.5 py-3 text-slate-600 font-mono">
                      {formatDate(tx.transaction_date)}
                    </td>
                    <td className="px-3.5 py-3 font-medium text-slate-800">
                      {tx.description}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 border border-slate-200">
                        {tx.category || "Sem Categoria"}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3.5 py-3 text-right font-semibold font-mono ${
                        isPositive ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {formatCurrency(tx.amount_cents)}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-center">
                      <button
                        onClick={() => setInspectingRaw(tx)}
                        title="Ver dados brutos da linha do CSV"
                        className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-slate-600 hover:bg-slate-200 transition-colors"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                        <span className="text-[11px]">JSON</span>
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleStartEdit(tx)}
                          title="Editar transação"
                          className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 transition-colors"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(tx.id, tx.description)}
                          disabled={deletingId === tx.id}
                          title="Eliminar transação"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-50"
                        >
                          {deletingId === tx.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Editar Transação */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                Editar Transação
              </h3>
              <button
                onClick={() => setEditingTx(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  required
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Montante (€) - Usa sinal de menos (-) para despesas
                </label>
                <input
                  type="text"
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  placeholder="-15.50"
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Categoria
                </label>
                <input
                  type="text"
                  required
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="mt-6 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  disabled={isUpdating}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      A guardar...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Guardar Alterações
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Inspecionar Raw Data */}
      {inspectingRaw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Dados Originais da Linha CSV
                </h3>
              </div>
              <button
                onClick={() => setInspectingRaw(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <p className="text-xs text-slate-500 mb-2">
                Estes são todos os campos capturados na leitura original do ficheiro:
              </p>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-4 font-mono text-xs text-emerald-400">
                {JSON.stringify(inspectingRaw.raw_data, null, 2)}
              </pre>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectingRaw(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
