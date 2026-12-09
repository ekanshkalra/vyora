import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';

export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const supabase = await createServerSupabase();

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('handle', handle)
    .eq('is_public', true)
    .single();

  if (!profile) notFound();

  const [{ count: dsaCount }, { data: projects }, { data: progress }] = await Promise.all([
    supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', profile.id),
    supabase.from('projects').select('*').eq('user_id', profile.id).eq('is_featured', true),
    supabase.from('user_roadmap_progress').select('status').eq('user_id', profile.id)
  ]);

  const completedNodes = (progress || []).filter(p => p.status === 'completed' || p.status === 'skipped').length;
  const studyHours = ((profile.total_study_minutes || 0) / 60).toFixed(1);

  return (
    <main className="min-h-screen max-w-4xl mx-auto px-4 py-12 space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="font-extrabold text-white tracking-tight">
          VYORA <span className="text-xs font-medium text-emerald-400">· Progress, in motion.</span>
        </Link>
        <span className="text-xs text-slate-400">Verified Proof-of-Work Profile</span>
      </div>

      <section className="glass-card rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-white">{profile.full_name || `@${profile.handle}`}</h1>
            <p className="text-sm text-slate-400 mt-1">
              @{profile.handle} · {profile.college || 'CS/AI Student'} · Year {profile.current_year} ({profile.branch})
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 self-start">
            {profile.streak_days}-day study streak
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">DSA Solved</div>
            <div className="text-2xl font-extrabold text-sky-400">{dsaCount || 0}</div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Roadmap Nodes</div>
            <div className="text-2xl font-extrabold text-emerald-400">{completedNodes}</div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Focus Hours</div>
            <div className="text-2xl font-extrabold text-amber-400">{studyHours}h</div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Featured Projects</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(projects || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-xs text-slate-400 col-span-full">
              No featured projects published yet.
            </div>
          ) : (
            (projects || []).map((p: any) => (
              <article key={p.id} className="glass-card rounded-2xl p-5 space-y-2">
                <h3 className="font-bold text-white">{p.title}</h3>
                <p className="text-xs text-slate-400">{p.impact_summary}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(p.tech_stack || []).map((t: string) => (
                    <span key={t} className="px-2 py-0.5 rounded bg-slate-800 text-[11px] text-slate-300">{t}</span>
                  ))}
                </div>
                <div className="flex gap-3 pt-2 text-xs font-semibold">
                  {p.repo_url && <a href={p.repo_url} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">GitHub ↗</a>}
                  {p.demo_url && <a href={p.demo_url} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">Live Demo ↗</a>}
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
