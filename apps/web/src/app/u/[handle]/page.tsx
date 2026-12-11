import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ArrowUpRight, Flame, FolderGit2, ShieldCheck } from 'lucide-react';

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
  const skills = Array.isArray(profile.known_skills) ? (profile.known_skills as string[]) : [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-xs">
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

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6 vyora-enter">
        <Card elevated className="p-6 sm:p-8 space-y-6">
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-4">
              <div className="text-xs text-[var(--text-secondary)]">DSA Solved</div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                {dsaCount || 0}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-4">
              <div className="text-xs text-[var(--text-secondary)]">Roadmap Milestones</div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                {completedNodes}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-4">
              <div className="text-xs text-[var(--text-secondary)]">Focus Hours</div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                {studyHours}h
              </div>
            </div>
          </div>

          {skills.length > 0 && (
            <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--text-muted)] mr-1">Verified baseline:</span>
              {skills.map(skill => (
                <Badge key={skill} variant="neutral">
                  {skill.replace(/_/g, ' ')}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">Featured Projects</h2>
          {(projects || []).length === 0 ? (
            <EmptyState
              icon={FolderGit2}
              title="No featured projects published yet"
              description="Featured engineering projects added in the ATS Resume Builder appear here automatically."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(projects || []).map((p: any) => (
                <Card key={p.id} interactive className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{p.title}</h3>
                      {p.window_label && (
                        <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                          {p.window_label}
                        </span>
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
                  {(p.repo_url || p.demo_url) && (
                    <div className="flex items-center gap-4 pt-3 border-t border-[var(--border)] text-xs font-medium">
                      {p.repo_url && (
                        <a
                          href={p.repo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                        >
                          GitHub <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {p.demo_url && (
                        <a
                          href={p.demo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent-secondary)] hover:underline"
                        >
                          Live Demo <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
