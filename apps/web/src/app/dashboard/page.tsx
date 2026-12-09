import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { Navbar } from '@/components/Navbar';

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/');

  const [{ data: profile }, { data: progress }, { data: resProg }, { data: history }, { count: dsaCount }] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('user_roadmap_progress').select('status').eq('user_id', user.id),
      supabase
        .from('user_resource_progress')
        .select('progress_pct, visits_count, resume_note, last_opened_at, resources(id, title, url, resource_type)')
        .eq('user_id', user.id)
        .order('last_opened_at', { ascending: false })
        .limit(4),
      supabase
        .from('resource_history')
        .select('action, progress_pct, source, created_at, resources(title, url)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(8),
      supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', user.id)
    ]);

  if (profile && !profile.onboarding_completed) redirect('/onboarding');

  const completedNodes = (progress || []).filter(p => p.status === 'completed' || p.status === 'skipped').length;
  const totalStudyHrs = ((profile?.total_study_minutes || 0) / 60).toFixed(1);

  return (
    <div className="min-h-screen">
      <Navbar handle={profile?.handle} streakDays={profile?.streak_days} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {profile?.college || 'VYORA'} · Year {profile?.current_year || 1} {profile?.branch}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
              Welcome back, {profile?.full_name || profile?.handle}
            </h1>
          </div>
          <Link
            href={`/u/${profile?.handle}`}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 self-start"
          >
            View Public Profile /u/{profile?.handle} ↗
          </Link>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Roadmap Milestones</div>
            <div className="text-2xl font-extrabold text-white mt-1">{completedNodes}</div>
            <div className="text-xs text-emerald-400 mt-1">Completed &amp; auto-skipped</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">DSA Solved</div>
            <div className="text-2xl font-extrabold text-white mt-1">{dsaCount || 0}</div>
            <div className="text-xs text-sky-400 mt-1">Synced + SM-2 queue</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Focus Time Logged</div>
            <div className="text-2xl font-extrabold text-white mt-1">{totalStudyHrs}h</div>
            <div className="text-xs text-amber-400 mt-1">{profile?.streak_days || 0}-day active streak</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Chrome Extension Key</div>
            <div className="text-xs font-mono text-emerald-300 mt-2 truncate">{profile?.extension_api_key}</div>
            <div className="text-[11px] text-slate-400 mt-1">Paste in VYORA Extension popup</div>
          </div>
        </div>

        {/* Continue Watching + Recent History */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white">Continue Where You Left Off</h2>
              <Link href="/library" className="text-xs font-semibold text-emerald-400 hover:text-emerald-300">
                Open My Library →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(resProg || []).length === 0 ? (
                <p className="text-xs text-slate-400 col-span-full py-6 text-center">
                  Open a playlist or doc in My Library to see live YouTube-style progress cards here.
                </p>
              ) : (
                (resProg || []).map((row: any, idx: number) => (
                  <a
                    key={idx}
                    href={row.resources?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between hover:border-emerald-500/40 transition"
                  >
                    <div className="p-3.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="uppercase font-bold text-rose-300">{row.resources?.resource_type}</span>
                        <span className="font-mono">{row.visits_count} clicks · {row.progress_pct}%</span>
                      </div>
                      <div className="font-bold text-sm text-white mt-1 line-clamp-1">{row.resources?.title}</div>
                      <div className="text-xs text-slate-400 mt-1 truncate">{row.resume_note || 'Click to resume'}</div>
                    </div>
                    <div className="h-1.5 bg-slate-800 w-full">
                      <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${row.progress_pct}%` }} />
                    </div>
                  </a>
                ))
              )}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-white">Recent Watch &amp; Link History</h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(history || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No activity logged yet.</p>
              ) : (
                (history || []).map((h: any, i: number) => (
                  <div key={i} className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-200 truncate">{h.resources?.title}</div>
                      <div className="text-[11px] text-slate-400">{h.action} ({h.source})</div>
                    </div>
                    <span className="font-mono text-emerald-400 shrink-0">{h.progress_pct}%</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
