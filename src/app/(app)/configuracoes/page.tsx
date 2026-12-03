import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/SettingsClient";
import type {
  Category,
  Goal,
  Invitation,
  MerchantRule,
  Profile,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
    `${proto}://${host}`;

  const [profileRes, profilesListRes, invRes, rulesRes, catRes, goalsRes] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase
        .from("invitations")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("merchant_rules")
        .select("*")
        .eq("user_id", user.id)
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

  const profile: Profile = profileRes.data ?? {
    id: user.id,
    email: user.email || "",
    full_name: null,
    role: "USER",
    theme_preference: "light",
    created_at: new Date().toISOString(),
  };

  const profilesList: Profile[] = profilesListRes.data || [profile];
  const invitations: Invitation[] = invRes.data || [];
  const rules: MerchantRule[] = rulesRes.data || [];
  const categories: Category[] = catRes.data || [];
  const goals: Goal[] = goalsRes.data || [];

  return (
    <SettingsClient
      profile={profile}
      profilesList={profilesList}
      invitations={invitations}
      rules={rules}
      categories={categories}
      goals={goals}
      appOrigin={appOrigin}
    />
  );
}
