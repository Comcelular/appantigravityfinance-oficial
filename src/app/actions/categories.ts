"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { CategoryType } from "@/types/database";

export interface CategoryActionResult {
  success: boolean;
  error?: string;
}

export async function upsertCategory(payload: {
  id?: string;
  name: string;
  icon: string;
  color: string;
  type: CategoryType;
  monthlyBudgetLimit: number | null;
}): Promise<CategoryActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      return { success: false, error: "O nome da categoria é obrigatório." };
    }

    const limit =
      payload.monthlyBudgetLimit !== null &&
      Number.isFinite(payload.monthlyBudgetLimit) &&
      payload.monthlyBudgetLimit >= 0
        ? Math.round(payload.monthlyBudgetLimit * 100) / 100
        : null;

    if (payload.id) {
      const { error } = await supabase
        .from("categories")
        .update({
          name: trimmedName,
          icon: payload.icon,
          color: payload.color,
          type: payload.type,
          monthly_budget_limit: limit,
        })
        .eq("id", payload.id)
        .eq("user_id", user.id);

      if (error) return { success: false, error: error.message };
    } else {
      await supabase.from("profiles").upsert(
        { id: user.id, email: user.email ?? "" },
        { onConflict: "id", ignoreDuplicates: true }
      );

      const { error } = await supabase.from("categories").insert({
        user_id: user.id,
        name: trimmedName,
        icon: payload.icon,
        color: payload.color,
        type: payload.type,
        monthly_budget_limit: limit,
      });

      if (error) return { success: false, error: error.message };
    }

    revalidatePath("/categorias");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao guardar categoria.",
    };
  }
}

export async function deleteCategory(id: string): Promise<CategoryActionResult> {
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
      .from("categories")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/categorias");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao apagar categoria.",
    };
  }
}
