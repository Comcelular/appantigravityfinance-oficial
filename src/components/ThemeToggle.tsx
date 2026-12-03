"use client";

import { useSyncExternalStore, useTransition } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { updateThemePreference } from "@/app/actions/profile";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

const emptySubscribe = () => () => {};

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [isPending, startTransition] = useTransition();

  const isDark = mounted && resolvedTheme === "dark";

  const handleToggle = () => {
    const nextTheme = isDark ? "light" : "dark";
    setTheme(nextTheme);
    startTransition(async () => {
      await updateThemePreference(nextTheme);
    });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-label={isDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
      title={isDark ? "Tema Claro" : "Tema Escuro"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-[#121215] dark:text-zinc-200 dark:hover:bg-zinc-800 min-h-[40px]",
        className
      )}
    >
      {mounted ? (
        isDark ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-slate-600" />
        )
      ) : (
        <Sun className="h-4 w-4 text-slate-400" />
      )}
      {!compact && (
        <span>{mounted ? (isDark ? "Claro" : "Escuro") : "Tema"}</span>
      )}
    </button>
  );
}
