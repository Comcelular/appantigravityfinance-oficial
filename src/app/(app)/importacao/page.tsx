import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ImportUploader } from "@/components/imports/ImportUploader";
import { ImportBatchesList } from "@/components/imports/ImportBatchesList";
import type { ImportBatch } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ImportacaoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: batchesData } = await supabase
    .from("import_batches")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const batches: ImportBatch[] = batchesData || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Importação CSV / XLSX
        </h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Importa extratos Millennium BCP (Conta à Ordem ou Cartão) e outros ficheiros com deduplicação inteligente e regras contábeis automáticas.
        </p>
      </div>

      <ImportUploader />

      <ImportBatchesList batches={batches} />
    </div>
  );
}
