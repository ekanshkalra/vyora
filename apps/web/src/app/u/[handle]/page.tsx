import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ArrowUpRight, Flame, FolderGit2, ShieldCheck } from 'lucide-react';
import { safeExternalUrl } from '@/lib/url';

export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const supabase = await createServerSupabase();

  // Read exclusively from the hardened public_profiles view (never exposes extension_api_key or email)
  const { data: profile } = await supabase
    .from('public_profiles')
    .select(
      'id, handle, full_name, college, branch, current_year, grad_year, known_skills, streak_days, total_study_minutes, is_public'
    )
    .eq('handle', handle)
    .maybeSingle();

  if (!profile) notFound();

  const [{ count: dsaCount }, { data: projects }, { data: progress }] = await Promise.all([
    supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', profile.id),
    supabase.from('projects').select('*').eq('user_id', profile.id).eq('is_featured', true),
    supabase.from('user_roadmap_progress').select('node_id, status').eq('user_id', profile.id)
  ]);

  const completedNodes = new Set(
    (progress || []).filter(p => p.status === 'completed' || p.status === 'skipped').map(p => p.node_id)
  ).size;
  const studyHours = ((profile.total_study_minutes || 0) / 60).toFixed(1);
  const skills = Array.isArray(profile.known_skills) ? (profile.known_skills as string[]) : [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-semibold text-xs">
              V
            </div>
            <span className="font-semibold text-sm text-[var(--text-primary)]">VYORA</span>
            <span className="text-xs text-[var(--text-muted)] hidden sm:inline">· Progress, in motion.</span>
          </Link>
          <Badge variant="accent">
            <ShieldCheck className="w-3 h-3" /> Verified Proof-of-Work
          </Badge>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-10 vyora-enter">
        {/* Editorial Profile Header */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                {profile.full_name || `@${profile.handle}`}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                <span className="font-mono text-[var(--text-primary)]">@{profile.handle}</span> ·{' '}
                {profile.college || 'CS / Engineering Student'} · Year {profile.current_year} ({profile.branch})
              </p>
            </div>
            <Badge variant="warning" className="self-start py-1 px-2.5">
              <Flame className="w-3.5 h-3.5" /> {profile.streak_days}-day study streak
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] border border-[var(--border)] rounded-xl bg-secondary/60">
            <div className="p-4">
              <div className="text-xs text-[var(--text-secondary)]">DSA Solved</div>
              <div className="font-mono text-2xl font-semibold tabular-nums mt-1">{dsaCount || 0}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[var(--text-secondary)]">Roadmap Milestones</div>
              <div className="font-mono text-2xl font-semibold tabular-nums mt-1">{completedNodes}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[var(--text-secondary)]">Focus Hours</div>
              <div className="font-mono text-2xl font-semibold tabular-nums mt-1">{studyHours}h</div>
            </div>
          </div>

          {skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--text-muted)] mr-1">Verified baseline:</span>
              {skills.map(skill => (
                <Badge key={skill} variant="neutral">
                  {skill.replace(/_/g, ' ')}
                </Badge>
              ))}
            </div>
          )}
        </section>

        {/* Structured Featured Projects List */}
        <section className="space-y-4 pt-6 border-t border-[var(--border)]">
          <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">Featured Projects</h2>
          {(projects || []).length === 0 ? (
            <EmptyState
              icon={FolderGit2}
              title="No featured projects published yet"
              description="Featured engineering projects added in the ATS Resume Builder appear here automatically."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {(projects || []).map((p: any) => {
                const safeRepoUrl = safeExternalUrl(p.repo_url);
                const safeDemoUrl = safeExternalUrl(p.demo_url);
                return (
                <article key={p.id} className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{p.title}</h3>
                      {p.window_label && (
                        <span className="font-mono text-xs text-[var(--text-muted)]">{p.window_label}</span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{p.impact_summary}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(p.tech_stack || []).map((t: string) => (
                        <Badge key={t} variant="neutral">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  {(safeRepoUrl || safeDemoUrl) && (
                    <div className="flex items-center gap-4 shrink-0 text-xs font-medium">
                      {safeRepoUrl && (
                        <a
                          href={safeRepoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                        >
                          GitHub <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {safeDemoUrl && (
                        <a
                          href={safeDemoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent-secondary)] hover:underline"
                        >
                          Live Demo <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
