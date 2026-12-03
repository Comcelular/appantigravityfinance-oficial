"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface GoalActionResult {
  success: boolean;
  error?: string;
}

export async function upsertGoal(payload: {
  id?: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  color: string;
  icon: string;
}): Promise<GoalActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const name = payload.name.trim();
    if (!name) {
      return { success: false, error: "O nome da meta é obrigatório." };
    }

    if (!Number.isFinite(payload.targetAmount) || payload.targetAmount <= 0) {
      return {
        success: false,
        error: "O valor pretendido deve ser maior que zero.",
      };
    }

    const safeTarget = Math.round(payload.targetAmount * 100) / 100;
    const safeCurrent = Math.max(
      0,
      Math.round((Number(payload.currentAmount) || 0) * 100) / 100
    );

    if (payload.id) {
      const { error } = await supabase
        .from("goals")
        .update({
          name,
          target_amount: safeTarget,
          current_amount: safeCurrent,
          deadline: payload.deadline || null,
          color: payload.color,
          icon: payload.icon,
        })
        .eq("id", payload.id)
        .eq("user_id", user.id);

      if (error) return { success: false, error: error.message };
    } else {
      await supabase.from("profiles").upsert(
        { id: user.id, email: user.email ?? "" },
        { onConflict: "id", ignoreDuplicates: true }
      );

      const { error } = await supabase.from("goals").insert({
        user_id: user.id,
        name,
        target_amount: safeTarget,
        current_amount: safeCurrent,
        deadline: payload.deadline || null,
        color: payload.color,
        icon: payload.icon,
      });

      if (error) return { success: false, error: error.message };
    }

    revalidatePath("/metas");
    revalidatePath("/dashboard");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao guardar meta.",
    };
  }
}

export async function deleteGoal(goalId: string): Promise<GoalActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { error } = await supabase
      .from("goals")
      .delete()
      .eq("id", goalId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/metas");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao apagar meta.",
    };
  }
}

export async function linkGoalRule(payload: {
  goalId: string;
  matchPattern: string;
  movementType: "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL";
  cleanDisplayName?: string;
}): Promise<GoalActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const pattern = payload.matchPattern.trim();
    if (!pattern) {
      return {
        success: false,
        error: "Indica uma palavra-chave (ex: POUPANCA, CAIXA).",
      };
    }

    const { error } = await supabase.from("merchant_rules").insert({
      user_id: user.id,
      match_pattern: pattern,
      clean_display_name: payload.cleanDisplayName?.trim() || null,
      target_goal_id: payload.goalId,
      target_nature: payload.movementType,
      is_recurring: false,
    });

    if (error) return { success: false, error: error.message };

    revalidatePath("/metas");
    revalidatePath("/configuracoes");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao associar regra à meta.",
    };
  }
}

export async function recordManualGoalMovement(payload: {
  goalId: string;
  movementType: "GOAL_DEPOSIT" | "GOAL_WITHDRAWAL";
  amount: number;
  postingDate: string;
  description: string;
}): Promise<GoalActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const safeAmount = Math.round(Math.abs(payload.amount) * 100) / 100;
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      return { success: false, error: "O valor deve ser superior a zero." };
    }

    const { data: goal } = await supabase
      .from("goals")
      .select("id, name, current_amount")
      .eq("id", payload.goalId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!goal) {
      return { success: false, error: "Meta não encontrada." };
    }

    const desc =
      payload.description.trim() ||
      (payload.movementType === "GOAL_DEPOSIT"
        ? `Aporte manual - ${goal.name}`
        : `Resgate manual - ${goal.name}`);

    const { error: txError } = await supabase.from("transactions").insert({
      user_id: user.id,
      import_batch_id: null,
      goal_id: goal.id,
      source_type: "BANK",
      nature: payload.movementType,
      posting_date: payload.postingDate,
      raw_description: desc,
      clean_merchant: desc,
      amount: safeAmount,
      unique_hash: `manual-goal-${randomUUID()}`,
    });

    if (txError) return { success: false, error: txError.message };

    const delta =
      payload.movementType === "GOAL_DEPOSIT" ? safeAmount : -safeAmount;
    const nextAmount = Math.max(
      0,
      Math.round((Number(goal.current_amount) + delta) * 100) / 100
    );

    await supabase
      .from("goals")
      .update({ current_amount: nextAmount })
      .eq("id", goal.id)
      .eq("user_id", user.id);

    revalidatePath("/metas");
    revalidatePath("/transacoes");
    revalidatePath("/dashboard");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao registar movimento.",
    };
  }
}
