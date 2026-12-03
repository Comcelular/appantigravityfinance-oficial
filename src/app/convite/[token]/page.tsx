import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AcceptInviteForm } from "@/components/convite/AcceptInviteForm";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function loadPendingInvite(token: string): Promise<{
  inviteEmail: string | null;
  invalidReason: string | null;
}> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {
      inviteEmail: null,
      invalidReason:
        "O servidor ainda não tem a chave SUPABASE_SERVICE_ROLE_KEY configurada.",
    };
  }

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("invitations")
    .select("email, status, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (!invite) {
    return { inviteEmail: null, invalidReason: "Convite não encontrado." };
  }

  if (invite.status !== "PENDING") {
    return {
      inviteEmail: null,
      invalidReason: "Este convite já foi utilizado ou revogado.",
    };
  }

  if (new Date(invite.expires_at).getTime() < Date.now()) {
    return { inviteEmail: null, invalidReason: "Este convite já expirou." };
  }

  return { inviteEmail: invite.email, invalidReason: null };
}

export default async function ConvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { inviteEmail, invalidReason } = await loadPendingInvite(token);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#09090B]">
      {inviteEmail ? (
        <AcceptInviteForm token={token} email={inviteEmail} />
      ) : (
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-zinc-800 dark:bg-[#121215]">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#F59E0B]" />
          <h1 className="mt-4 text-lg font-bold">Convite Indisponível</h1>
          <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
            {invalidReason}
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white"
          >
            Ir para Login
          </Link>
        </div>
      )}
    </div>
  );
}
