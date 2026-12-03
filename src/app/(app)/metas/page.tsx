import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { GoalsClient } from "@/components/goals/GoalsClient";
import type { Goal, MerchantRule, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function MetasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [goalsRes, rulesRes, txRes] = await Promise.all([
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("merchant_rules")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .not("goal_id", "is", null)
      .order("posting_date", { ascending: false }),
  ]);

  const goals: Goal[] = goalsRes.data || [];
  const rules: MerchantRule[] = rulesRes.data || [];
  const goalTransactions: Transaction[] = txRes.data || [];

  return (
    <GoalsClient
      goals={goals}
      rules={rules}
      goalTransactions={goalTransactions}
    />
  );
}
