"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Edit2,
  Link2,
  Loader2,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteGoal,
  linkGoalRule,
  recordManualGoalMovement,
  upsertGoal,
} from "@/app/actions/goals";
import { useGlobalFilters } from "@/components/providers/GlobalFilterProvider";
import { filterTransactionsByBounds, getPeriodBounds } from "@/lib/filters";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { Goal, MerchantRule, Transaction } from "@/types/database";

interface GoalsClientProps {
  goals: Goal[];
  rules: MerchantRule[];
  goalTransactions: Transaction[];
}

const COLOR_PRESETS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EC4899"];

export function GoalsClient({
  goals,
  rules,
  goalTransactions,
}: GoalsClientProps) {
  const { source, periodMode, month, startDate, endDate } = useGlobalFilters();

  // Modal Criar/Editar Meta
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [goalName, setGoalName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("0");
  const [deadline, setDeadline] = useState("");
  const [color, setColor] = useState("#10B981");

  // Modal Regra Bancária para Meta
  const [ruleModalGoal, setRuleModalGoal] = useState<Goal | null>(null);
  const [rulePattern, setRulePattern] = useState("POUPANCA");
  const [ruleMovementType, setRuleMovementType] = useState<
    "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL"
  >("GOAL_DEPOSIT");

  // Modal Movimento Manual (Aporte / Resgate)
  const [movementModalGoal, setMovementModalGoal] = useState<Goal | null>(null);
  const [movementType, setMovementType] = useState<
    "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL"
  >("GOAL_DEPOSIT");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementDate, setMovementDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [movementDesc, setMovementDesc] = useState("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const bounds = useMemo(
    () => getPeriodBounds({ periodMode, month, startDate, endDate }),
    [periodMode, month, startDate, endDate]
  );

  const filteredMovements = useMemo(
    () =>
      filterTransactionsByBounds(
        goalTransactions,
        source,
        bounds.startDate,
        bounds.endDate,
        { applyUnifiedCardExclusion: false }
      ),
    [goalTransactions, source, bounds.startDate, bounds.endDate]
  );

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalName("");
    setTargetAmount("");
    setCurrentAmount("0");
    setDeadline("");
    setColor("#10B981");
    setErrorMsg(null);
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: Goal) => {
    setEditingGoal(g);
    setGoalName(g.name);
    setTargetAmount(String(g.target_amount));
    setCurrentAmount(String(g.current_amount));
    setDeadline(g.deadline || "");
    setColor(g.color || "#10B981");
    setErrorMsg(null);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedTarget = parseFloat(targetAmount.replace(",", "."));
    const parsedCurrent = parseFloat(currentAmount.replace(",", ".") || "0");

    startTransition(async () => {
      const res = await upsertGoal({
        id: editingGoal?.id,
        name: goalName,
        targetAmount: isNaN(parsedTarget) ? 0 : parsedTarget,
        currentAmount: isNaN(parsedCurrent) ? 0 : parsedCurrent,
        deadline: deadline || null,
        color,
        icon: "piggy-bank",
      });

      if (res.success) {
        setGoalModalOpen(false);
      } else {
        setErrorMsg(res.error || "Erro ao guardar meta.");
      }
    });
  };

  const handleLinkRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleModalGoal) return;
    setErrorMsg(null);

    startTransition(async () => {
      const res = await linkGoalRule({
        goalId: ruleModalGoal.id,
        matchPattern: rulePattern,
        movementType: ruleMovementType,
        cleanDisplayName: ruleModalGoal.name,
      });

      if (res.success) {
        setRuleModalGoal(null);
      } else {
        setErrorMsg(res.error || "Erro ao associar regra.");
      }
    });
  };

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModalGoal) return;
    setErrorMsg(null);
    const parsed = parseFloat(movementAmount.replace(",", "."));

    startTransition(async () => {
      const res = await recordManualGoalMovement({
        goalId: movementModalGoal.id,
        movementType,
        amount: isNaN(parsed) ? 0 : parsed,
        postingDate: movementDate,
        description: movementDesc,
      });

      if (res.success) {
        setMovementAmount("");
        setMovementDesc("");
        setMovementModalGoal(null);
      } else {
        setErrorMsg(res.error || "Erro ao registar movimento.");
      }
    });
  };

  const handleDeleteGoal = (id: string) => {
    startTransition(async () => {
      const res = await deleteGoal(id);
      setConfirmDeleteId(null);
      if (!res.success) {
        setErrorMsg(res.error || "Erro ao apagar meta.");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Metas & Caixas</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Caixas de poupança integradas ao banco: aportes (`GOAL_DEPOSIT`) e resgates (`GOAL_WITHDRAWAL`) sem distorcer despesas ou receitas.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewGoal}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-600 dark:bg-[#34D399] dark:text-zinc-950"
        >
          <Plus className="h-4 w-4" />
          Nova Meta
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444] dark:border-red-900/50 dark:bg-red-950/30">
          {errorMsg}
        </div>
      )}

      {goals.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-zinc-800 dark:bg-[#121215]">
          <Target className="mb-3 h-10 w-10 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm font-medium">Nenhuma meta financeira criada</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Cria uma caixa de poupança (ex.: Fundo de Emergência, Férias) e associa palavras-chave como `POUPANCA` ou `CAIXA`.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {goals.map((goal) => {
            const target = Number(goal.target_amount);
            const saved = Number(goal.current_amount);
            const remaining = Math.max(0, target - saved);
            const pct =
              target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
            const linkedRules = rules.filter((r) => r.target_goal_id === goal.id);
            const movements = filteredMovements.filter(
              (tx) => tx.goal_id === goal.id
            );

            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#121215]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: goal.color || "#10B981" }}
                      >
                        <PiggyBank className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold">
                          {goal.name}
                        </h3>
                        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                          <Calendar className="h-3.5 w-3.5" />
                          {goal.deadline
                            ? `Prazo: ${formatDate(goal.deadline)}`
                            : "Sem prazo definido"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGoal(goal)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
                        title="Editar meta"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === goal.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          className="rounded-lg bg-[#EF4444] px-2 py-1 text-[10px] font-semibold text-white"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(goal.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/30"
                          title="Apagar meta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Métricas e Barra */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-zinc-900/60">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Guardado
                      </p>
                      <p className="font-bold tabular-nums text-[#10B981] dark:text-[#34D399]">
                        {formatCurrency(saved)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Objetivo
                      </p>
                      <p className="font-bold tabular-nums">
                        {formatCurrency(target)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Restante
                      </p>
                      <p className="font-bold tabular-nums text-[#F59E0B]">
                        {formatCurrency(remaining)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-500 dark:text-zinc-400">Progresso</span>
                      <span className="tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: goal.color || "#10B981",
                        }}
                      />
                    </div>
                  </div>

                  {/* Regras Bancárias Vinculadas */}
                  <div className="mt-4">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Regras Bancárias Vinculadas
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {linkedRules.length === 0 ? (
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                          Nenhuma regra associada ainda
                        </span>
                      ) : (
                        linkedRules.map((rule) => (
                          <span
                            key={rule.id}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            <Link2 className="h-3 w-3 text-[#10B981]" />
                            {rule.match_pattern}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Histórico de Movimentações da Meta */}
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-zinc-800">
                    <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Movimentações Recentes ({movements.length})
                    </p>
                    {movements.length === 0 ? (
                      <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                        Sem aportes ou resgates no período selecionado.
                      </p>
                    ) : (
                      <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                        {movements.slice(0, 6).map((mov) => {
                          const isDeposit = mov.nature === "GOAL_DEPOSIT";
                          return (
                            <li
                              key={mov.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-1.5 dark:bg-zinc-900/40"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isDeposit ? (
                                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                                ) : (
                                  <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                                )}
                                <span className="truncate">{mov.clean_merchant}</span>
                                <span className="text-[10px] text-slate-400 tabular-nums">
                                  {formatDate(mov.posting_date)}
                                </span>
                              </div>
                              <span
                                className={cn(
                                  "whitespace-nowrap font-semibold tabular-nums",
                                  isDeposit
                                    ? "text-[#10B981] dark:text-[#34D399]"
                                    : "text-[#F59E0B]"
                                )}
                              >
                                {isDeposit ? "+" : "-"}
                                {formatCurrency(Number(mov.amount))}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Ações Rápidas da Meta */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMovementModalGoal(goal);
                      setMovementType("GOAL_DEPOSIT");
                      setMovementAmount("");
                      setMovementDesc("");
                      setErrorMsg(null);
                    }}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#10B981] hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-[#34D399]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Aporte / Resgate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRuleModalGoal(goal);
                      setRulePattern("POUPANCA");
                      setRuleMovementType("GOAL_DEPOSIT");
                      setErrorMsg(null);
                    }}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Vincular Regra CSV
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Meta */}
      {goalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">
                {editingGoal ? "Editar Meta" : "Nova Meta"}
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Nome da Meta</label>
                <input
                  type="text"
                  required
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="Ex.: Fundo de Emergência, Férias 2027"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#10B981] focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Valor Pretendido (€)
                  </label>
                  <input
                    type="text"
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    placeholder="5000,00"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Saldo Atual (€)
                  </label>
                  <input
                    type="text"
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Prazo (Opcional)
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Cor</label>
                <div className="flex items-center gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setColor(preset)}
                      className={cn(
                        "h-7 w-7 rounded-full border-2",
                        color === preset
                          ? "border-slate-900 dark:border-white"
                          : "border-transparent"
                      )}
                      style={{ backgroundColor: preset }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium dark:border-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Guardar Meta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Vincular Regra Bancária */}
      {ruleModalGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">
                Vincular Regra a &ldquo;{ruleModalGoal.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalGoal(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleLinkRule} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Palavra-chave / Padrão no Extrato
                </label>
                <input
                  type="text"
                  required
                  value={rulePattern}
                  onChange={(e) => setRulePattern(e.target.value)}
                  placeholder="Ex.: POUPANCA, CAIXA, TRF P/ POUPANCA"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Tipo de Movimento
                </label>
                <select
                  value={ruleMovementType}
                  onChange={(e) =>
                    setRuleMovementType(
                      e.target.value as "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="GOAL_DEPOSIT">Aporte na Meta (GOAL_DEPOSIT)</option>
                  <option value="GOAL_WITHDRAWAL">Resgate da Meta (GOAL_WITHDRAWAL)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRuleModalGoal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium dark:border-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Vincular Regra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registar Aporte / Resgate Manual */}
      {movementModalGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-semibold">
                Movimento em &ldquo;{movementModalGoal.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setMovementModalGoal(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordMovement} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Tipo</label>
                <select
                  value={movementType}
                  onChange={(e) =>
                    setMovementType(
                      e.target.value as "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="GOAL_DEPOSIT">Aporte (Soma na Meta)</option>
                  <option value="GOAL_WITHDRAWAL">Resgate (Subtrai da Meta)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Montante (€)</label>
                  <input
                    type="text"
                    required
                    value={movementAmount}
                    onChange={(e) => setMovementAmount(e.target.value)}
                    placeholder="150,00"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Data</label>
                  <input
                    type="date"
                    required
                    value={movementDate}
                    onChange={(e) => setMovementDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Descrição (Opcional)
                </label>
                <input
                  type="text"
                  value={movementDesc}
                  onChange={(e) => setMovementDesc(e.target.value)}
                  placeholder="Ex.: Reforço mensal de poupança"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMovementModalGoal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium dark:border-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white dark:bg-[#34D399] dark:text-zinc-950"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Registar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
