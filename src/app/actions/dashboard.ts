"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ChartType, Json } from "@/types/database";

export interface DashboardActionResult {
  success: boolean;
  error?: string;
}

export async function createDashboardWidget(payload: {
  title: string;
  metricType: string;
  chartType: ChartType;
  configJson?: Json;
}): Promise<DashboardActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const title = payload.title.trim();
    if (!title) {
      return { success: false, error: "O título do card é obrigatório." };
    }

    const { data: existing } = await supabase
      .from("dashboard_widgets")
      .select("position")
      .eq("user_id", user.id)
      .order("position", { ascending: false })
      .limit(1);

    const nextPosition = ((existing && existing[0]?.position) ?? 0) + 1;

    await supabase.from("profiles").upsert(
      { id: user.id, email: user.email ?? "" },
      { onConflict: "id", ignoreDuplicates: true }
    );

    const { error } = await supabase.from("dashboard_widgets").insert({
      user_id: user.id,
      title,
      metric_type: payload.metricType,
      chart_type: payload.chartType,
      config_json: payload.configJson ?? {},
      position: nextPosition,
    });

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao criar widget.",
    };
  }
}

export async function updateDashboardWidgetChartType(
  widgetId: string,
  chartType: ChartType
): Promise<DashboardActionResult> {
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
      .from("dashboard_widgets")
      .update({ chart_type: chartType })
      .eq("id", widgetId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao atualizar gráfico.",
    };
  }
}

export async function deleteDashboardWidget(
  widgetId: string
): Promise<DashboardActionResult> {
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
      .from("dashboard_widgets")
      .delete()
      .eq("id", widgetId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao apagar widget.",
    };
  }
}
