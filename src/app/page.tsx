import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { SummaryCards } from "@/components/SummaryCards";
import { UploadArea } from "@/components/UploadArea";
import { FileHistory } from "@/components/FileHistory";
import { TransactionsTable } from "@/components/TransactionsTable";
import { ImportedFile, Transaction } from "@/types/database.types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();

  // 1. Obter utilizador autenticado
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. Procurar ficheiros importados do utilizador
  const { data: filesData } = await (supabase
    .from("imported_files") as any)
    .select("*")
    .order("created_at", { ascending: false });

  const files: ImportedFile[] = filesData || [];

  // 3. Procurar transações do utilizador
  const { data: transactionsData } = await (supabase
    .from("transactions") as any)
    .select("*")
    .order("transaction_date", { ascending: false });

  const transactions: Transaction[] = transactionsData || [];

  // 4. Calcular métricas agregadas
  let totalBalanceCents = 0;
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;

  transactions.forEach((tx) => {
    totalBalanceCents += tx.amount_cents;
    if (tx.amount_cents > 0) {
      totalIncomeCents += tx.amount_cents;
    } else {
      totalExpenseCents += tx.amount_cents;
    }
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Barra de Navegação */}
      <Navbar userEmail={user.email || "Utilizador"} />

      {/* Conteúdo Principal */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Cartões de Resumo */}
        <SummaryCards
          totalBalanceCents={totalBalanceCents}
          totalIncomeCents={totalIncomeCents}
          totalExpenseCents={totalExpenseCents}
          totalTransactions={transactions.length}
          totalFiles={files.length}
        />

        {/* Secção de Importação e Histórico de Ficheiros */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5">
            <UploadArea />
          </div>
          <div className="lg:col-span-7">
            <FileHistory files={files} />
          </div>
        </div>

        {/* Tabela de Transações */}
        <div>
          <TransactionsTable transactions={transactions} />
        </div>
      </main>

      {/* Rodapé */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          Finanças Pessoais &bull; Next.js App Router, TypeScript, Tailwind CSS e Supabase
        </div>
      </footer>
    </div>
  );
}
