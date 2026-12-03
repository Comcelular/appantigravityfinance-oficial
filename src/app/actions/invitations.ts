"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface AcceptInviteResult {
  success: boolean;
  error?: string;
}

export async function acceptInvitation(payload: {
  token: string;
  fullName: string;
  password: string;
}): Promise<AcceptInviteResult> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return {
        success: false,
        error:
          "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor para ativar convites.",
      };
    }

    if (!payload.password || payload.password.length < 6) {
      return {
        success: false,
        error: "A palavra-passe deve ter pelo menos 6 caracteres.",
      };
    }

    const admin = createAdminClient();
    const { data: invite, error: fetchError } = await admin
      .from("invitations")
      .select("*")
      .eq("token", payload.token)
      .maybeSingle();

    if (fetchError || !invite) {
      return { success: false, error: "Convite inválido ou não encontrado." };
    }

    if (invite.status !== "PENDING") {
      return { success: false, error: "Este convite já foi utilizado ou revogado." };
    }

    if (new Date(invite.expires_at).getTime() < Date.now()) {
      return { success: false, error: "Este convite já expirou." };
    }

    const { error: createUserError } = await admin.auth.admin.createUser({
      email: invite.email,
      password: payload.password,
      email_confirm: true,
      user_metadata: {
        full_name: payload.fullName.trim() || null,
      },
    });

    if (createUserError) {
      return { success: false, error: createUserError.message };
    }

    await admin
      .from("invitations")
      .update({ status: "ACCEPTED" })
      .eq("id", invite.id);

    // Inicia sessão automaticamente para o novo utilizador
    const supabase = await createClient();
    await supabase.auth.signInWithPassword({
      email: invite.email,
      password: payload.password,
    });
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao aceitar convite.",
    };
  }

  redirect("/dashboard");
}
