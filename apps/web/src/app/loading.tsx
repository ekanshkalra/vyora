import { Skeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <div className="h-14 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-4 sm:px-8 flex items-center justify-between">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-8 w-28" />
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="space-y-2 pb-6 border-b border-[var(--border)]">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] border border-[var(--border)] rounded-xl bg-[var(--bg-secondary)]/60">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="p-5 space-y-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-1.5 w-full" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </main>
    </div>
  );
}
