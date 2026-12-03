"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { normalizeText } from "@/lib/accounting";
import type { TransactionNature } from "@/types/database";

export interface TransactionActionResult {
  success: boolean;
  error?: string;
}

function deriveRulePattern(rawDescription: string, customPattern?: string): string {
  const candidate = (customPattern ?? "").trim();
  if (candidate) return candidate;
  return rawDescription.replace(/\s+/g, " ").trim();
}

async function adjustGoalBalance(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  goalId: string,
  delta: number
) {
  if (!goalId || delta === 0) return;
  const { data: goal } = await supabase
    .from("goals")
    .select("current_amount")
    .eq("id", goalId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!goal) return;
  const nextAmount = Math.max(
    0,
    Math.round((Number(goal.current_amount) + delta) * 100) / 100
  );

  await supabase
    .from("goals")
    .update({ current_amount: nextAmount })
    .eq("id", goalId)
    .eq("user_id", userId);
}

function getGoalSignedEffect(nature: TransactionNature, amount: number): number {
  if (nature === "GOAL_DEPOSIT") return Math.abs(amount);
  if (nature === "GOAL_WITHDRAWAL") return -Math.abs(amount);
  return 0;
}

export async function updateTransactionWithRule(payload: {
  transactionId: string;
  cleanMerchant: string;
  categoryId: string | null;
  goalId: string | null;
  nature: TransactionNature;
  isRecurring: boolean;
  notes: string | null;
  ruleScope: "single" | "rule";
  matchPattern?: string;
  applyRuleToExisting?: boolean;
}): Promise<TransactionActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { data: existingTx, error: fetchError } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", payload.transactionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError || !existingTx) {
      return { success: false, error: "Transação não encontrada." };
    }

    const cleanMerchant = payload.cleanMerchant.trim() || existingTx.clean_merchant;

    // Reverter efeito anterior em meta (se havia)
    if (existingTx.goal_id) {
      const prevDelta = getGoalSignedEffect(
        existingTx.nature,
        Number(existingTx.amount)
      );
      if (prevDelta !== 0) {
        await adjustGoalBalance(supabase, user.id, existingTx.goal_id, -prevDelta);
      }
    }

    const { error: updateError } = await supabase
      .from("transactions")
      .update({
        clean_merchant: cleanMerchant,
        category_id: payload.categoryId,
        goal_id: payload.goalId,
        nature: payload.nature,
        is_recurring: payload.isRecurring,
        notes: payload.notes?.trim() || null,
      })
      .eq("id", existingTx.id)
      .eq("user_id", user.id);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    // Aplicar novo efeito em meta (se houver)
    if (payload.goalId) {
      const nextDelta = getGoalSignedEffect(
        payload.nature,
        Number(existingTx.amount)
      );
      if (nextDelta !== 0) {
        await adjustGoalBalance(supabase, user.id, payload.goalId, nextDelta);
      }
    }

    // Opção 2: Criar/Atualizar regra automática em merchant_rules
    if (payload.ruleScope === "rule") {
      const pattern = deriveRulePattern(
        existingTx.raw_description,
        payload.matchPattern
      );
      const normalizedPattern = normalizeText(pattern);

      const { data: existingRules } = await supabase
        .from("merchant_rules")
        .select("*")
        .eq("user_id", user.id);

      const matchedRule = (existingRules || []).find(
        (r) => normalizeText(r.match_pattern) === normalizedPattern
      );

      if (matchedRule) {
        await supabase
          .from("merchant_rules")
          .update({
            clean_display_name: cleanMerchant,
            target_category_id: payload.categoryId,
            target_goal_id: payload.goalId,
            target_nature: payload.nature,
            is_recurring: payload.isRecurring,
          })
          .eq("id", matchedRule.id)
          .eq("user_id", user.id);
      } else {
        await supabase.from("merchant_rules").insert({
          user_id: user.id,
          match_pattern: pattern,
          clean_display_name: cleanMerchant,
          target_category_id: payload.categoryId,
          target_goal_id: payload.goalId,
          target_nature: payload.nature,
          is_recurring: payload.isRecurring,
        });
      }

      // Opcionalmente aplica a transações existentes com o mesmo padrão
      if (payload.applyRuleToExisting) {
        const { data: allTxs } = await supabase
          .from("transactions")
          .select("id, raw_description")
          .eq("user_id", user.id)
          .neq("id", existingTx.id);

        const matchingIds = (allTxs || [])
          .filter((tx) => normalizeText(tx.raw_description).includes(normalizedPattern))
          .map((tx) => tx.id);

        if (matchingIds.length > 0) {
          await supabase
            .from("transactions")
            .update({
              clean_merchant: cleanMerchant,
              category_id: payload.categoryId,
              is_recurring: payload.isRecurring,
            })
            .in("id", matchingIds)
            .eq("user_id", user.id);
        }
      }
    }

    revalidatePath("/transacoes");
    revalidatePath("/dashboard");
    revalidatePath("/categorias");
    revalidatePath("/metas");
    revalidatePath("/configuracoes");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao atualizar transação.",
    };
  }
}

export async function deleteTransaction(
  transactionId: string
): Promise<TransactionActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { data: tx } = await supabase
      .from("transactions")
      .select("id, goal_id, nature, amount")
      .eq("id", transactionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!tx) {
      return { success: false, error: "Transação não encontrada." };
    }

    if (tx.goal_id) {
      const delta = getGoalSignedEffect(tx.nature, Number(tx.amount));
      if (delta !== 0) {
        await adjustGoalBalance(supabase, user.id, tx.goal_id, -delta);
      }
    }

    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", transactionId)
      .eq("user_id", user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/transacoes");
    revalidatePath("/dashboard");
    revalidatePath("/categorias");
    revalidatePath("/metas");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao apagar transação.",
    };
  }
}
