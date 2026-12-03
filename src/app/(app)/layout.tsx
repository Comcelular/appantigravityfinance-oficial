import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { GlobalFilterProvider } from "@/components/providers/GlobalFilterProvider";
import { AppShell } from "@/components/layout/AppShell";
import type { Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("email, full_name, role, theme_preference")
    .eq("id", user.id)
    .maybeSingle();

  const profile: Pick<Profile, "email" | "full_name" | "role"> = {
    email: profileData?.email || user.email || "Utilizador",
    full_name: profileData?.full_name ?? null,
    role: profileData?.role ?? "USER",
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B]" />
      }
    >
      <GlobalFilterProvider>
        <AppShell profile={profile}>{children}</AppShell>
      </GlobalFilterProvider>
    </Suspense>
  );
}
