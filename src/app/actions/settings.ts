"use server";

import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import { createClient } from "@/lib/supabase/server";
import type { Invitation, TransactionNature } from "@/types/database";

export interface InviteActionResult {
  success: boolean;
  error?: string;
  data?: {
    invitation: Invitation;
    inviteLink: string;
    emailSent: boolean;
    emailMessage?: string;
  };
}

export interface SettingsActionResult {
  success: boolean;
  error?: string;
}

async function resolveAppBaseUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function createHybridInvitation(
  emailInput: string
): Promise<InviteActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const email = emailInput.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { success: false, error: "Indica um endereço de e-mail válido." };
    }

    await supabase.from("profiles").upsert(
      { id: user.id, email: user.email ?? "" },
      { onConflict: "id", ignoreDuplicates: true }
    );

    const token = randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: invitation, error: insertError } = await supabase
      .from("invitations")
      .insert({
        invited_by: user.id,
        email,
        token,
        status: "PENDING",
        expires_at: expiresAt,
      })
      .select("*")
      .single();

    if (insertError || !invitation) {
      return {
        success: false,
        error: insertError?.message || "Erro ao criar convite.",
      };
    }

    const baseUrl = await resolveAppBaseUrl();
    const inviteLink = `${baseUrl}/convite/${token}`;

    // Envio automático via Resend (se RESEND_API_KEY estiver configurada)
    let emailSent = false;
    let emailMessage = "RESEND_API_KEY não configurada — partilha o link manualmente.";
    const resendKey = process.env.RESEND_API_KEY?.trim();

    if (resendKey) {
      try {
        const resend = new Resend(resendKey);
        const fromAddress =
          process.env.RESEND_FROM_EMAIL?.trim() ||
          "Finanças Pessoais <onboarding@resend.dev>";

        const { error: resendError } = await resend.emails.send({
          from: fromAddress,
          to: [email],
          subject: "Convite para Finanças Pessoais",
          html: `
            <div style="font-family: sans-serif; line-height: 1.6; color: #0F172A;">
              <h2>Foste convidado para a aplicação Finanças Pessoais</h2>
              <p>Recebeste um convite de <strong>${user.email ?? "Administrador"}</strong> para aceder à plataforma.</p>
              <p>
                <a href="${inviteLink}" style="display: inline-block; background: #10B981; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">
                  Aceitar Convite e Criar Acesso
                </a>
              </p>
              <p style="font-size: 12px; color: #64748B;">
                Ou copia este link: ${inviteLink}<br />
                Este convite expira em 7 dias.
              </p>
            </div>
          `,
        });

        if (resendError) {
          emailMessage = `Convite criado, mas o envio via Resend falhou: ${resendError.message}`;
        } else {
          emailSent = true;
          emailMessage = `E-mail enviado automaticamente para ${email} via Resend.`;
        }
      } catch (mailErr: unknown) {
        emailMessage =
          mailErr instanceof Error
            ? `Convite criado, mas erro ao enviar e-mail: ${mailErr.message}`
            : "Convite criado, mas não foi possível enviar o e-mail.";
      }
    }

    revalidatePath("/configuracoes");

    return {
      success: true,
      data: {
        invitation,
        inviteLink,
        emailSent,
        emailMessage,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao gerar convite.",
    };
  }
}

export async function revokeInvitation(
  invitationId: string
): Promise<SettingsActionResult> {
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
      .from("invitations")
      .update({ status: "REVOKED" })
      .eq("id", invitationId);

    if (error) return { success: false, error: error.message };

    revalidatePath("/configuracoes");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao revogar convite.",
    };
  }
}

export async function upsertMerchantRule(payload: {
  id?: string;
  matchPattern: string;
  cleanDisplayName: string | null;
  targetCategoryId: string | null;
  targetGoalId: string | null;
  targetNature: TransactionNature | null;
  isRecurring: boolean;
}): Promise<SettingsActionResult> {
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
      return { success: false, error: "O padrão de texto é obrigatório." };
    }

    if (payload.id) {
      const { error } = await supabase
        .from("merchant_rules")
        .update({
          match_pattern: pattern,
          clean_display_name: payload.cleanDisplayName?.trim() || null,
          target_category_id: payload.targetCategoryId,
          target_goal_id: payload.targetGoalId,
          target_nature: payload.targetNature,
          is_recurring: payload.isRecurring,
        })
        .eq("id", payload.id)
        .eq("user_id", user.id);

      if (error) return { success: false, error: error.message };
    } else {
      await supabase.from("profiles").upsert(
        { id: user.id, email: user.email ?? "" },
        { onConflict: "id", ignoreDuplicates: true }
      );

      const { error } = await supabase.from("merchant_rules").insert({
        user_id: user.id,
        match_pattern: pattern,
        clean_display_name: payload.cleanDisplayName?.trim() || null,
        target_category_id: payload.targetCategoryId,
        target_goal_id: payload.targetGoalId,
        target_nature: payload.targetNature,
        is_recurring: payload.isRecurring,
      });

      if (error) return { success: false, error: error.message };
    }

    revalidatePath("/configuracoes");
    revalidatePath("/metas");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao guardar regra.",
    };
  }
}

export async function deleteMerchantRule(
  ruleId: string
): Promise<SettingsActionResult> {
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
      .from("merchant_rules")
      .delete()
      .eq("id", ruleId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/configuracoes");
    revalidatePath("/metas");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao apagar regra.",
    };
  }
}

export async function updateProfileName(
  fullName: string
): Promise<SettingsActionResult> {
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
      .from("profiles")
      .update({ full_name: fullName.trim() || null })
      .eq("id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/configuracoes");
    revalidatePath("/", "layout");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao atualizar perfil.",
    };
  }
}
