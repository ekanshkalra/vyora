export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <div className="h-14 border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between">
        <div className="h-4 w-40 rounded bg-[var(--bg-surface-2)] animate-pulse" />
        <div className="h-7 w-28 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
      </div>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8 space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-[var(--bg-surface-2)]" />
          <div className="h-8 w-64 rounded-lg bg-[var(--bg-surface-2)]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="card p-4 h-[132px] bg-[var(--bg-surface)]" />
            ))}
          </div>
          <div className="lg:col-span-5 card p-5 h-[276px] bg-[var(--bg-surface)]" />
          <div className="lg:col-span-3 card p-5 h-[276px] bg-[var(--bg-surface)]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 card p-5 h-64 bg-[var(--bg-surface)]" />
          <div className="lg:col-span-4 card p-5 h-64 bg-[var(--bg-surface)]" />
        </div>
      </main>
    </div>
  );
}
