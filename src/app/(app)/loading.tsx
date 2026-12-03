export default function AppLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-lg bg-slate-200 dark:bg-zinc-800" />
          <div className="h-4 w-72 rounded-lg bg-slate-200 dark:bg-zinc-800" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-slate-200 dark:bg-zinc-800" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
      </div>

      <div className="h-72 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
    </div>
  );
}
