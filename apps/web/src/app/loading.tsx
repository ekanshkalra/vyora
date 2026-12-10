export default function Loading() {
  return (
    <div className="min-h-screen bg-[#070b14]">
      <div className="border-b border-slate-800/80 bg-[#070b14]/90 h-16 px-4 sm:px-6 flex items-center justify-between max-w-7xl mx-auto">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="w-8 h-8 rounded-xl bg-slate-800" />
          <div className="space-y-1">
            <div className="h-3.5 w-16 rounded bg-slate-800" />
            <div className="h-2 w-24 rounded bg-slate-800/70" />
          </div>
        </div>
        <div className="flex items-center gap-2 animate-pulse">
          <div className="h-7 w-20 rounded-xl bg-slate-800/80" />
          <div className="h-7 w-20 rounded-xl bg-slate-800/80" />
          <div className="h-7 w-20 rounded-xl bg-slate-800/80 hidden sm:block" />
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-slate-800" />
          <div className="h-8 w-64 rounded-xl bg-slate-800/90" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="glass-card rounded-2xl p-4 space-y-2">
              <div className="h-3 w-24 rounded bg-slate-800" />
              <div className="h-7 w-16 rounded bg-slate-800/90" />
              <div className="h-3 w-28 rounded bg-slate-800/60" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 glass-card rounded-2xl p-5 h-56 bg-slate-900/50" />
          <div className="glass-card rounded-2xl p-5 h-56 bg-slate-900/50" />
        </div>
      </main>
    </div>
  );
}
