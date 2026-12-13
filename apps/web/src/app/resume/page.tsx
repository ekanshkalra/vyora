'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { FieldLabel, Input, Textarea } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { generateAtsLatex } from '@/lib/resumeLatex';
import { safeExternalUrl } from '@/lib/url';
import type { PortfolioProject } from '@/types/database';
import { Download, Printer, Plus, Trash2, Star, FolderGit2, ExternalLink } from 'lucide-react';

export default function ResumeBuilderPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, profile, authChecked, loading: profileLoading } = useProfile();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [dsaCount, setDsaCount] = useState(0);

  // Add project form
  const [title, setTitle] = useState('');
  const [windowLabel, setWindowLabel] = useState('2026–2027');
  const [stack, setStack] = useState('C++, OOP, STL');
  const [repoUrl, setRepoUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [impact, setImpact] = useState('');
  const [saving, setSaving] = useState(false);
  const [originHost, setOriginHost] = useState('');

  useEffect(() => {
    setOriginHost(window.location.host);
  }, []);

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  const loadProjects = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data: projs, error: projErr }, { count, error: countErr }] = await Promise.all([
        supabase.from('projects').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', userId)
      ]);

      if (projErr || countErr) {
        setLoadError((projErr || countErr)?.message || 'Failed to load resume data.');
        return;
      }

      setProjects((projs || []) as PortfolioProject[]);
      setDsaCount(count || 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading resume data.');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, supabase]);

  useEffect(() => {
    if (session?.user?.id) {
      loadProjects();
    }
  }, [loadProjects, session?.user?.id]);

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    if (!userId || !title.trim()) return;

    const rawRepo = repoUrl.trim();
    const rawDemo = demoUrl.trim();
    const safeRepo = rawRepo ? safeExternalUrl(rawRepo) : '';
    const safeDemo = rawDemo ? safeExternalUrl(rawDemo) : '';

    if (rawRepo && !safeRepo) {
      toast({ title: 'Invalid GitHub URL', description: 'Use a valid http:// or https:// URL.', tone: 'error' });
      return;
    }
    if (rawDemo && !safeDemo) {
      toast({ title: 'Invalid Demo URL', description: 'Use a valid http:// or https:// URL.', tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: userId,
          title: title.trim(),
          window_label: windowLabel.trim() || '2026–2027',
          tech_stack: stack
            .split(',')
            .map(s => s.trim())
            .filter(Boolean),
          repo_url: safeRepo || '',
          demo_url: safeDemo || '',
          impact_summary: impact.trim(),
          is_featured: true
        })
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not add project', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setProjects(prev => [data as PortfolioProject, ...prev]);
        setTitle('');
        setRepoUrl('');
        setDemoUrl('');
        setImpact('');
        toast({ title: 'Project added to resume', tone: 'success' });
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleFeatured(proj: PortfolioProject) {
    const next = !proj.is_featured;
    setProjects(prev => prev.map(p => (p.id === proj.id ? { ...p, is_featured: next } : p)));
    const { error } = await supabase.from('projects').update({ is_featured: next }).eq('id', proj.id);
    if (error) {
      setProjects(prev => prev.map(p => (p.id === proj.id ? { ...p, is_featured: !next } : p)));
      toast({ title: 'Could not update project', description: error.message, tone: 'error' });
    }
  }

  async function removeProject(proj: PortfolioProject) {
    const { error } = await supabase.from('projects').delete().eq('id', proj.id);
    if (error) {
      toast({ title: 'Could not remove project', description: error.message, tone: 'error' });
      return;
    }
    setProjects(prev => prev.filter(p => p.id !== proj.id));
    toast({ title: `Removed ${proj.title}`, tone: 'info' });
  }

  function downloadTex() {
    if (!profile) return;
    const tex = generateAtsLatex(
      profile,
      projects.filter(p => p.is_featured),
      dsaCount,
      profile.known_skills || []
    );
    const blob = new Blob([tex], { type: 'application/x-tex' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.handle}_vyora_resume.tex`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: 'Exported LaTeX resume (.tex)', tone: 'success' });
  }

  const featuredProjects = projects.filter(p => p.is_featured);
  const isFetching = loading || (profileLoading && !profile);

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] print:bg-white">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter print:max-w-none print:p-0">
        <div className="print:hidden">
          <PageHeader
            eyebrow="Career Output"
            title="ATS Resume Builder"
            description="Manage featured projects and export your verified VYORA profile to LaTeX or a clean 1-page printable PDF."
            actions={
              <>
                <Button type="button" variant="secondary" onClick={() => window.print()} disabled={isFetching}>
                  <Printer className="w-4 h-4" /> Print / PDF
                </Button>
                <Button type="button" onClick={downloadTex} disabled={isFetching || !profile}>
                  <Download className="w-4 h-4" /> Export LaTeX (.tex)
                </Button>
              </>
            }
          />
        </div>

        {loadError && (
          <div className="print:hidden">
            <ErrorBanner title="Could not load projects" message={loadError} onRetry={loadProjects} />
          </div>
        )}

        {/* Split Studio Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Split Panel: Editor Controls (Theme-consistent, zero card clutter) */}
          <div className="lg:col-span-5 lg:pr-6 lg:border-r lg:border-[var(--border)] space-y-8 print:hidden">
            <section className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Add Engineering Project</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Starred projects populate both your resume sheet and public profile.
                </p>
              </div>

              <form onSubmit={addProject} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="res-title">Project Title *</FieldLabel>
                    <Input
                      id="res-title"
                      required
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="e.g. VYORA Sync Engine"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="res-window">Timeline</FieldLabel>
                    <Input
                      id="res-window"
                      value={windowLabel}
                      onChange={e => setWindowLabel(e.target.value)}
                      placeholder="2026–2027"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="res-stack">Tech Stack (comma separated)</FieldLabel>
                  <Input
                    id="res-stack"
                    value={stack}
                    onChange={e => setStack(e.target.value)}
                    placeholder="TypeScript, Next.js, PostgreSQL"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="res-repo">GitHub Repo URL</FieldLabel>
                    <Input
                      id="res-repo"
                      type="url"
                      value={repoUrl}
                      onChange={e => setRepoUrl(e.target.value)}
                      placeholder="https://github.com/..."
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="res-demo">Live Demo URL</FieldLabel>
                    <Input
                      id="res-demo"
                      type="url"
                      value={demoUrl}
                      onChange={e => setDemoUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="res-impact">Impact Bullet</FieldLabel>
                  <Textarea
                    id="res-impact"
                    rows={2}
                    value={impact}
                    onChange={e => setImpact(e.target.value)}
                    placeholder="Engineered ... reducing latency by 40% across ..."
                  />
                </div>

                <Button type="submit" loading={saving} className="w-full">
                  <Plus className="w-4 h-4" /> Add Project
                </Button>
              </form>
            </section>

            <section className="pt-6 border-t border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Saved Projects ({projects.length})
                </h2>
                <Badge variant="accent">{featuredProjects.length} on resume</Badge>
              </div>

              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : projects.length === 0 ? (
                <EmptyState
                  icon={FolderGit2}
                  title="No projects added yet"
                  description="Add a project above to populate your ATS resume and LaTeX export."
                />
              ) : (
                <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {projects.map(p => (
                    <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{p.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                          {(p.tech_stack || []).join(', ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleFeatured(p)}
                          title={p.is_featured ? 'Included on resume' : 'Hidden from resume'}
                          className={`p-1.5 rounded-md border text-xs transition-colors ${
                            p.is_featured
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-secondary)] border-[var(--border)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeProject(p)}
                          aria-label={`Remove ${p.title}`}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--error)] hover:bg-[var(--error-soft)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Split Panel: Isolated Conventional Paper Sheet */}
          <div className="lg:col-span-7 print:col-span-12">
            <div className="mb-2.5 flex items-center justify-between text-xs text-[var(--text-muted)] print:hidden">
              <span>Live 1-Page ATS Document Preview</span>
              <span className="font-mono">US Letter · Conventional Print Sheet</span>
            </div>

            <section
              aria-label="ATS Resume Paper Preview"
              className="bg-white text-[#111827] border border-[#D1D5DB] rounded-lg p-7 sm:p-10 shadow-sm space-y-5 print:border-0 print:shadow-none print:rounded-none print:p-0"
              style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}
            >
              {isFetching ? (
                <div className="space-y-4 animate-pulse">
                  <div className="h-7 w-48 mx-auto rounded bg-neutral-200" />
                  <div className="h-3 w-72 mx-auto rounded bg-neutral-200" />
                  <div className="h-24 w-full rounded bg-neutral-100 mt-4" />
                </div>
              ) : (
                <>
                  <header className="text-center border-b border-[#D1D5DB] pb-3.5">
                    <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
                      {profile?.full_name || 'Your Name'}
                    </h2>
                    <p className="text-xs text-[#4B5563] mt-1">
                      {profile?.college || 'College / University'} · {profile?.branch || 'Computer Science'} (Class of{' '}
                      {profile?.grad_year || 2030})
                      {profile?.github_username ? ` · github.com/${profile.github_username}` : ''}
                      {profile?.handle
                        ? ` · ${originHost ? `${originHost}/u/${profile.handle}` : `/u/${profile.handle}`}`
                        : ''}
                    </p>
                  </header>

                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1F2937] border-b border-[#D1D5DB] pb-0.5">
                      Education
                    </h3>
                    <div className="flex items-baseline justify-between gap-2 text-xs text-[#111827]">
                      <span className="font-bold">{profile?.college || 'University'}</span>
                      <span className="italic text-[#4B5563]">Expected {profile?.grad_year || 2030}</span>
                    </div>
                    <p className="text-xs text-[#374151]">
                      B.Tech in {profile?.branch || 'Computer Science & AI/ML'} (Year {profile?.current_year || 1})
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1F2937] border-b border-[#D1D5DB] pb-0.5">
                      Technical Skills &amp; Problem Solving
                    </h3>
                    <p className="text-xs text-[#1F2937] leading-relaxed">
                      <span className="font-bold">Core Skills:</span>{' '}
                      {profile?.known_skills && profile.known_skills.length > 0
                        ? profile.known_skills.map(s => s.replace(/_/g, ' ')).join(', ')
                        : 'C++, Python, Data Structures & Algorithms, SQL, Git/GitHub'}
                    </p>
                    <p className="text-xs text-[#1F2937]">
                      <span className="font-bold">DSA Practice:</span> {dsaCount}+ solved problems{' '}
                      {profile?.leetcode_username ? `(LeetCode: ${profile.leetcode_username})` : '(C++ / Python)'}
                    </p>
                  </section>

                  <section className="space-y-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1F2937] border-b border-[#D1D5DB] pb-0.5">
                      Projects
                    </h3>
                    {featuredProjects.length === 0 ? (
                      <p className="text-xs text-[#6B7280] italic">
                        Add or star a project in the editor to populate your resume.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {featuredProjects.map(p => {
                          const safeRepo = safeExternalUrl(p.repo_url);
                          const safeDemo = safeExternalUrl(p.demo_url);
                          return (
                          <div key={p.id} className="space-y-0.5">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-baseline gap-1.5">
                                <span className="font-bold text-[#111827]">{p.title}</span>
                                {p.tech_stack && p.tech_stack.length > 0 && (
                                  <span className="text-[#4B5563] italic">
                                    | {p.tech_stack.join(', ')}
                                  </span>
                                )}
                                {(safeRepo || safeDemo) && (
                                  <span className="inline-flex items-center gap-2 ml-1 text-[11px] font-normal text-[#374151]">
                                    {safeRepo && (
                                      <a
                                        href={safeRepo}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-0.5 underline hover:text-[#111827]"
                                      >
                                        GitHub
                                        <ExternalLink className="w-2.5 h-2.5 print:hidden" />
                                      </a>
                                    )}
                                    {safeDemo && (
                                      <a
                                        href={safeDemo}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-0.5 underline hover:text-[#111827]"
                                      >
                                        Live
                                        <ExternalLink className="w-2.5 h-2.5 print:hidden" />
                                      </a>
                                    )}
                                  </span>
                                )}
                              </div>
                              <span className="italic text-[#4B5563] shrink-0">{p.window_label || '2026–2027'}</span>
                            </div>
                            <p className="text-xs text-[#1F2937] leading-relaxed pl-3">
                              •{' '}
                              {p.impact_summary ||
                                'Designed, implemented, and documented end-to-end engineering project.'}
                            </p>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
