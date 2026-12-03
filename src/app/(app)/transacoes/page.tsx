import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import type { Category, Goal, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function TransacoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [txRes, catRes, goalsRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("posting_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
  ]);

  const transactions: Transaction[] = txRes.data || [];
  const categories: Category[] = catRes.data || [];
  const goals: Goal[] = goalsRes.data || [];

  return (
    <TransactionsClient
      transactions={transactions}
      categories={categories}
      goals={goals}
    />
  );
}
