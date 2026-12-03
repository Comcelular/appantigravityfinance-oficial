import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CategoriesClient } from "@/components/categories/CategoriesClient";
import type { Category, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CategoriasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [catRes, txRes] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("posting_date", { ascending: false }),
  ]);

  const categories: Category[] = catRes.data || [];
  const transactions: Transaction[] = txRes.data || [];

  return (
    <CategoriesClient categories={categories} transactions={transactions} />
  );
}
