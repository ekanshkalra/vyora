'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { calculateNextReview } from '@/lib/sm2';
import type { DsaProblem } from '@/types/database';
import { RefreshCw, Brain, Plus, CheckCircle2, Search, Terminal } from 'lucide-react';

const TOPICS = [
  'Arrays & Strings',
  'Hashing & Two Pointers',
  'Binary Search & Sorting',
  'Recursion & Backtracking',
  'Linked Lists',
  'Stacks & Queues',
  'Trees & BSTs',
  'Heaps',
  'Graphs',
  'Dynamic Programming'
];

function difficultyBadge(diff: 'easy' | 'medium' | 'hard'): 'success' | 'warning' | 'error' {
  if (diff === 'easy') return 'success';
  if (diff === 'hard') return 'error';
  return 'warning';
}

export default function DsaQueuePage() {
  const supabase = useMemo(() => createClient(), []);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState<DsaProblem[]>([]);
  const [lcUser, setLcUser] = useState('');
  const [ghUser, setGhUser] = useState('');
  const [lcStats, setLcStats] = useState<{ total: number; easy: number; medium: number; hard: number } | null>(null);
  const [ghStats, setGhStats] = useState<{ publicRepos: number; recentPushEvents: number } | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Add problem form
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [platform, setPlatform] = useState<DsaProblem['platform']>('leetcode');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [usedHint, setUsedHint] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Table filter
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | 'easy' | 'medium' | 'hard'>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        setLoading(false);
        return;
      }
      const [{ data: probs }, { data: prof }] = await Promise.all([
        supabase.from('dsa_problems').select('*').eq('user_id', user.id).order('solved_at', { ascending: false }),
        supabase.from('profiles').select('leetcode_username, github_username').eq('id', user.id).single()
      ]);
      if (!active) return;
      setProblems((probs || []) as DsaProblem[]);
      if (prof?.leetcode_username) setLcUser(prof.leetcode_username);
      if (prof?.github_username) setGhUser(prof.github_username);
      setLoading(false);
    }
    loadData();
    return () => {
      active = false;
    };
  }, [supabase]);

  async function syncExternalPlatforms() {
    setSyncing(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase
        .from('profiles')
        .update({
          leetcode_username: lcUser.trim(),
          github_username: ghUser.trim()
        })
        .eq('id', user.id);
    }
    let syncedAny = false;
    if (lcUser.trim()) {
      const r = await fetch(`/api/sync/leetcode?username=${encodeURIComponent(lcUser.trim())}`);
      if (r.ok) {
        setLcStats(await r.json());
        syncedAny = true;
      }
    }
    if (ghUser.trim()) {
      const r = await fetch(`/api/sync/github?username=${encodeURIComponent(ghUser.trim())}`);
      if (r.ok) {
        setGhStats(await r.json());
        syncedAny = true;
      }
    }
    setSyncing(false);
    toast({
      title: syncedAny ? 'Profiles synced' : 'Saved usernames',
      description: syncedAny ? 'Fetched live metrics from connected platforms.' : 'Enter a valid handle to pull stats.',
      tone: syncedAny ? 'success' : 'info'
    });
  }

  async function addProblem(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !title.trim()) return;

    setSubmitting(true);
    const firstReview = usedHint ? calculateNextReview(3, 0, 0, 2.5) : null;
    const { data, error } = await supabase
      .from('dsa_problems')
      .insert({
        user_id: user.id,
        title: title.trim(),
        platform,
        topic,
        difficulty,
        used_hint: usedHint,
        interval_days: firstReview?.intervalDays || 0,
        ease_factor: firstReview?.easeFactor || 2.5,
        repetitions: 0,
        next_review_at: firstReview?.nextReviewAt || null
      })
      .select()
      .single();

    setSubmitting(false);

    if (error) {
      toast({ title: 'Could not log problem', description: error.message, tone: 'error' });
      return;
    }

    if (data) {
      setProblems(prev => [data as DsaProblem, ...prev]);
      setTitle('');
      toast({
        title: 'Problem logged',
        description: usedHint ? 'Scheduled for SM-2 spaced repetition.' : 'Recorded in your solved archive.',
        tone: 'success'
      });
    }
  }

  async function rateReview(prob: DsaProblem, quality: 1 | 3 | 4 | 5) {
    const next = calculateNextReview(quality, prob.repetitions, prob.interval_days, prob.ease_factor);
    const { data, error } = await supabase
      .from('dsa_problems')
      .update({
        repetitions: next.repetitions,
        interval_days: next.intervalDays,
        ease_factor: next.easeFactor,
        next_review_at: next.nextReviewAt,
        used_hint: quality < 5
      })
      .eq('id', prob.id)
      .select()
      .single();

    if (error) {
      toast({ title: 'Review update failed', description: error.message, tone: 'error' });
      return;
    }

    if (data) {
      setProblems(prev => prev.map(p => (p.id === prob.id ? (data as DsaProblem) : p)));
      toast({
        title: quality === 5 ? 'Marked as mastered' : `Rescheduled in ${next.intervalDays}d`,
        tone: 'success'
      });
    }
  }

  const now = new Date();
  const dueReviews = problems.filter(
    p => p.used_hint && (!p.next_review_at || new Date(p.next_review_at) <= now)
  );

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter(p => {
      if (topicFilter !== 'ALL' && p.topic !== topicFilter) return false;
      if (diffFilter !== 'ALL' && p.difficulty !== diffFilter) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.topic.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [diffFilter, problems, search, topicFilter]);

  const targetProgress = Math.min(100, Math.round((problems.length / 185) * 100));

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Problem Solving & Retention"
          title="DSA & SM-2 Spaced Repetition"
          description="Sync live LeetCode and GitHub metrics, log solved problems, and re-solve hint-assisted problems on a 3/7/21-day schedule."
          actions={
            <div className="flex items-center gap-2">
              <Badge variant="accent">
                <span className="font-mono tabular-nums">{problems.length}</span> / 185 target
              </Badge>
              <Badge variant={dueReviews.length > 0 ? 'warning' : 'success'}>
                <span className="font-mono tabular-nums">{dueReviews.length}</span> due today
              </Badge>
            </div>
          }
        />

        {/* Master Progress & Platform Sync */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <CardTitle>Interview Sheet Target</CardTitle>
                <span className="font-mono text-xs tabular-nums text-[var(--accent)]">{targetProgress}%</span>
              </div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {problems.length}{' '}
                <span className="text-sm font-normal text-[var(--text-muted)]">/ 185 problems</span>
              </div>
              <ProgressBar value={targetProgress} tone="accent" height="sm" />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setTopicFilter('ALL')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  topicFilter === 'ALL'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                All Topics
              </button>
              {TOPICS.map(t => {
                const count = problems.filter(p => p.topic === t).length;
                const active = topicFilter === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopicFilter(active ? 'ALL' : t)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span>{t}</span>
                    <span className="font-mono tabular-nums text-[10px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-7 p-5 space-y-4">
            <CardHeader>
              <div>
                <CardTitle>External Profile Sync</CardTitle>
                <CardDescription>Pull verified submission totals and recent push activity</CardDescription>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <FieldLabel htmlFor="lc-user">LeetCode Username</FieldLabel>
                <Input
                  id="lc-user"
                  value={lcUser}
                  onChange={e => setLcUser(e.target.value)}
                  placeholder="e.g. ekansh_dev"
                />
              </div>
              <div className="sm:col-span-5">
                <FieldLabel htmlFor="gh-user">GitHub Username</FieldLabel>
                <Input
                  id="gh-user"
                  value={ghUser}
                  onChange={e => setGhUser(e.target.value)}
                  placeholder="e.g. ekanshkalra"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  onClick={syncExternalPlatforms}
                  loading={syncing}
                  className="w-full"
                >
                  {!syncing && <RefreshCw className="w-3.5 h-3.5" />}
                  Sync
                </Button>
              </div>
            </div>

            {(lcStats || ghStats) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {lcStats && (
                  <>
                    <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">LeetCode Total</div>
                      <div className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                        {lcStats.total}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Easy / Med / Hard</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[var(--success)] mt-1.5">
                        {lcStats.easy} / {lcStats.medium} / {lcStats.hard}
                      </div>
                    </div>
                  </>
                )}
                {ghStats && (
                  <>
                    <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">GitHub Repos</div>
                      <div className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                        {ghStats.publicRepos}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Recent Pushes</div>
                      <div className="font-mono text-lg font-semibold tabular-nums text-[var(--accent-secondary)] mt-0.5">
                        {ghStats.recentPushEvents}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </Card>
        </section>

        {/* Due for SM-2 Revision */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[var(--warning)]" />
              <CardTitle>Due for Revision ({dueReviews.length})</CardTitle>
            </div>
            <Badge variant="neutral">SM-2 Spaced Repetition</Badge>
          </div>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : dueReviews.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Revision queue clear"
              description="You are caught up on every hint-assisted problem. Flag 'Used Hint' when logging a problem below to schedule automatic follow-up reviews."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)]">
              {dueReviews.map(p => (
                <div
                  key={p.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-[var(--text-primary)]">{p.title}</span>
                    <Badge variant={difficultyBadge(p.difficulty)}>{p.difficulty}</Badge>
                    <span className="text-xs text-[var(--text-muted)]">{p.topic}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button type="button" size="sm" variant="danger" onClick={() => rateReview(p, 1)}>
                      Again (1d)
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => rateReview(p, 3)}>
                      Hard
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => rateReview(p, 4)}>
                      Good
                    </Button>
                    <Button type="button" size="sm" onClick={() => rateReview(p, 5)}>
                      Mastered
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Log New Problem */}
        <Card className="p-5 space-y-4">
          <CardHeader>
            <div>
              <CardTitle>Log Solved Problem</CardTitle>
              <CardDescription>Record solutions and optionally queue them into SM-2 spaced repetition</CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={addProblem} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4">
              <FieldLabel htmlFor="dsa-title">Problem Title *</FieldLabel>
              <Input
                id="dsa-title"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. LRU Cache"
              />
            </div>
            <div className="lg:col-span-3">
              <FieldLabel htmlFor="dsa-topic">Topic</FieldLabel>
              <Select id="dsa-topic" value={topic} onChange={e => setTopic(e.target.value)}>
                {TOPICS.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
            <div className="lg:col-span-2">
              <FieldLabel htmlFor="dsa-diff">Difficulty</FieldLabel>
              <Select
                id="dsa-diff"
                value={difficulty}
                onChange={e => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>
            <div className="lg:col-span-1">
              <FieldLabel htmlFor="dsa-plat">Site</FieldLabel>
              <Select
                id="dsa-plat"
                value={platform}
                onChange={e => setPlatform(e.target.value as DsaProblem['platform'])}
              >
                <option value="leetcode">LC</option>
                <option value="striver">Striver</option>
                <option value="codeforces">CF</option>
                <option value="gfg">GFG</option>
                <option value="custom">Other</option>
              </Select>
            </div>
            <div className="lg:col-span-2 flex items-center gap-2">
              <label className="flex-1 h-9 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={usedHint}
                  onChange={e => setUsedHint(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span className="truncate">Hint (SM-2)</span>
              </label>
              <Button type="submit" loading={submitting}>
                <Plus className="w-3.5 h-3.5" /> Log
              </Button>
            </div>
          </form>
        </Card>

        {/* Problem Log Table */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Problem Log ({filteredProblems.length})</CardTitle>
              <CardDescription>Filter by difficulty, topic, or search by name</CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search problems..."
                  className="pl-8"
                />
              </div>
              <div className="w-32">
                <Select
                  aria-label="Filter difficulty"
                  value={diffFilter}
                  onChange={e => setDiffFilter(e.target.value as 'ALL' | 'easy' | 'medium' | 'hard')}
                >
                  <option value="ALL">All levels</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map(i => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : filteredProblems.length === 0 ? (
            <EmptyState
              icon={Terminal}
              title="No logged problems match"
              description={
                problems.length === 0
                  ? 'Log your first solved problem above to start tracking topics and spaced repetition.'
                  : 'Try clearing your search or topic filters.'
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Problem</TableHead>
                  <TableHead>Topic</TableHead>
                  <TableHead>Difficulty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Next Review</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {filteredProblems.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <span>{p.title}</span>
                      <span className="ml-2 font-mono text-[11px] uppercase text-[var(--text-muted)]">
                        {p.platform}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)]">{p.topic}</TableCell>
                    <TableCell>
                      <Badge variant={difficultyBadge(p.difficulty)}>{p.difficulty}</Badge>
                    </TableCell>
                    <TableCell>
                      {p.used_hint ? (
                        <Badge variant="warning">SM-2 active</Badge>
                      ) : (
                        <Badge variant="success">Solved clean</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-muted)]">
                      {p.next_review_at
                        ? new Date(p.next_review_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric'
                          })
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </main>
    </div>
  );
}
