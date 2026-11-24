import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Database } from "@/types/database.types";

/**
 * Cliente Supabase com permissões de administrador (Service Role).
 * 
 * ATENÇÃO DE SEGURANÇA:
 * - A SUPABASE_SERVICE_ROLE_KEY ignora completamente as políticas de Row Level Security (RLS).
 * - Este ficheiro NUNCA deve ser importado em ficheiros com diretiva 'use client' ou exposto ao browser.
 * - Usar exclusivamente em tarefas administrativas de backend (ex: criar buckets caso não existam, jobs de manutenção).
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY ou NEXT_PUBLIC_SUPABASE_URL não configurados no servidor."
    );
  }

  return createSupabaseClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
