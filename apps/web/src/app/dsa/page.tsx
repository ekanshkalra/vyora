'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { calculateNextReview } from '@/lib/sm2';
import { safeExternalUrl } from '@/lib/url';
import type { DsaProblem } from '@/types/database';
import {
  RefreshCw,
  Brain,
  Plus,
  CheckCircle2,
  Search,
  Terminal,
  AlertCircle,
  ExternalLink,
  Pencil,
  Trash2,
  Check,
  X
} from 'lucide-react';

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
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, profile, authChecked, patchProfile } = useProfile();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problems, setProblems] = useState<DsaProblem[]>([]);

  // External Sync State
  const [lcUser, setLcUser] = useState('');
  const [ghUser, setGhUser] = useState('');
  const [handlesSeeded, setHandlesSeeded] = useState(false);
  const [lcStats, setLcStats] = useState<{ total: number; easy: number; medium: number; hard: number } | null>(null);
  const [ghStats, setGhStats] = useState<{ publicRepos: number; recentPushEvents: number } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ tone: 'error' | 'warning' | 'success'; text: string } | null>(null);

  // Add problem form
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [platform, setPlatform] = useState<DsaProblem['platform']>('leetcode');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [problemUrl, setProblemUrl] = useState('');
  const [timeComplexity, setTimeComplexity] = useState('');
  const [spaceComplexity, setSpaceComplexity] = useState('');
  const [notes, setNotes] = useState('');
  const [usedHint, setUsedHint] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Per-row review lock + inline edit/delete state
  const [ratingIds, setRatingIds] = useState<Record<string, boolean>>({});
  const ratingLockRef = useRef<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    topic: string;
    platform: DsaProblem['platform'];
    difficulty: 'easy' | 'medium' | 'hard';
    problem_url: string;
    time_complexity: string;
    space_complexity: string;
    notes: string;
    used_hint: boolean;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Table filter
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | 'easy' | 'medium' | 'hard'>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  useEffect(() => {
    if (profile && !handlesSeeded) {
      setLcUser(profile.leetcode_username || '');
      setGhUser(profile.github_username || '');
      setHandlesSeeded(true);
    }
  }, [handlesSeeded, profile]);

  const loadProblems = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const { data, error } = await supabase
        .from('dsa_problems')
        .select('*')
        .eq('user_id', userId)
        .order('solved_at', { ascending: false });

      if (error) {
        setLoadError(error.message || 'Failed to load DSA problems.');
        return;
      }
      setProblems((data || []) as DsaProblem[]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading DSA problems.');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, supabase]);

  useEffect(() => {
    if (session?.user?.id) {
      loadProblems();
    }
  }, [loadProblems, session?.user?.id]);

  // BUG-03 Fix: persist handles ONLY after corresponding sync succeeds; always clear loading
  async function syncExternalPlatforms() {
    const userId = session?.user?.id;
    const trimmedLc = lcUser.trim();
    const trimmedGh = ghUser.trim();

    if (!trimmedLc) setLcStats(null);
    if (!trimmedGh) setGhStats(null);

    if (!trimmedLc && !trimmedGh) {
      setSyncNotice({ tone: 'warning', text: 'Enter a LeetCode or GitHub username to sync.' });
      return;
    }

    setSyncing(true);
    setSyncNotice(null);

    try {
      const errors: string[] = [];
      const successes: string[] = [];
      const updatesToSave: { leetcode_username?: string; github_username?: string } = {};

      const tasks: Promise<void>[] = [];

      if (trimmedLc) {
        tasks.push(
          (async () => {
            const res = await fetch(`/api/sync/leetcode?username=${encodeURIComponent(trimmedLc)}`);
            const body = await res.json().catch(() => null);
            if (!res.ok || !body) {
              setLcStats(null);
              errors.push(`LeetCode: ${body?.error || `HTTP ${res.status}`}`);
            } else {
              setLcStats(body);
              updatesToSave.leetcode_username = trimmedLc;
              successes.push('LeetCode');
            }
          })()
        );
      }

      if (trimmedGh) {
        tasks.push(
          (async () => {
            const res = await fetch(`/api/sync/github?username=${encodeURIComponent(trimmedGh)}`);
            const body = await res.json().catch(() => null);
            if (!res.ok || !body) {
              setGhStats(null);
              errors.push(`GitHub: ${body?.error || `HTTP ${res.status}`}`);
            } else {
              setGhStats(body);
              updatesToSave.github_username = trimmedGh;
              successes.push('GitHub');
            }
          })()
        );
      }

      await Promise.all(tasks);

      if (userId && Object.keys(updatesToSave).length > 0) {
        const { error: saveErr } = await supabase
          .from('profiles')
          .update(updatesToSave)
          .eq('id', userId);

        if (saveErr) {
          errors.push(`Profile save failed: ${saveErr.message}`);
        } else {
          patchProfile(updatesToSave);
        }
      }

      if (errors.length === 0 && successes.length > 0) {
        const msg = `Synced ${successes.join(' & ')} successfully.`;
        setSyncNotice({ tone: 'success', text: msg });
        toast({ title: msg, tone: 'success' });
      } else if (successes.length > 0 && errors.length > 0) {
        const msg = `Synced ${successes.join(', ')}. ${errors.join(' · ')}`;
        setSyncNotice({ tone: 'warning', text: msg });
        toast({ title: 'Partial sync completed', description: errors.join(' · '), tone: 'info' });
      } else {
        const msg = errors.join(' · ') || 'Sync failed.';
        setSyncNotice({ tone: 'error', text: msg });
        toast({ title: 'Sync failed', description: msg, tone: 'error' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error during sync.';
      setSyncNotice({ tone: 'error', text: msg });
      toast({ title: 'Network error during sync', description: msg, tone: 'error' });
    } finally {
      setSyncing(false);
    }
  }

  async function addProblem(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    if (!userId || !title.trim()) return;

    const rawUrl = problemUrl.trim();
    const safeUrl = rawUrl ? safeExternalUrl(rawUrl) : '';
    if (rawUrl && !safeUrl) {
      toast({ title: 'Invalid problem URL', description: 'Use a valid http:// or https:// URL.', tone: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const firstReview = usedHint ? calculateNextReview(3, 0, 0, 2.5) : null;
      const { data, error } = await supabase
        .from('dsa_problems')
        .insert({
          user_id: userId,
          title: title.trim(),
          platform,
          topic,
          difficulty,
          problem_url: safeUrl || '',
          time_complexity: timeComplexity.trim(),
          space_complexity: spaceComplexity.trim(),
          notes: notes.trim(),
          used_hint: usedHint,
          interval_days: firstReview?.intervalDays || 0,
          ease_factor: firstReview?.easeFactor || 2.5,
          repetitions: firstReview ? firstReview.repetitions : 0,
          next_review_at: firstReview?.nextReviewAt || null
        })
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not log problem', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setProblems(prev => [data as DsaProblem, ...prev]);
        setTitle('');
        setProblemUrl('');
        setTimeComplexity('');
        setSpaceComplexity('');
        setNotes('');
        toast({
          title: 'Problem logged',
          description: usedHint ? 'Scheduled for SM-2 spaced repetition (3d).' : 'Saved to problem log.',
          tone: 'success'
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function rateReview(prob: DsaProblem, quality: 1 | 3 | 4 | 5) {
    if (ratingLockRef.current[prob.id] || ratingIds[prob.id]) return;
    ratingLockRef.current[prob.id] = true;
    setRatingIds(prev => ({ ...prev, [prob.id]: true }));

    try {
      const next = calculateNextReview(quality, prob.repetitions, prob.interval_days, prob.ease_factor);
      const isMastered = quality === 5;
      const { data, error } = await supabase
        .from('dsa_problems')
        .update({
          repetitions: isMastered ? next.repetitions : next.repetitions,
          interval_days: next.intervalDays,
          ease_factor: next.easeFactor,
          next_review_at: isMastered ? null : next.nextReviewAt,
          used_hint: !isMastered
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
          title: isMastered ? 'Marked as mastered' : `Rescheduled in ${next.intervalDays}d`,
          tone: 'success'
        });
      }
    } finally {
      delete ratingLockRef.current[prob.id];
      setRatingIds(prev => {
        const copy = { ...prev };
        delete copy[prob.id];
        return copy;
      });
    }
  }

  function startEditProblem(prob: DsaProblem) {
    setEditingId(prob.id);
    setEditDraft({
      title: prob.title,
      topic: prob.topic,
      platform: prob.platform,
      difficulty: prob.difficulty,
      problem_url: prob.problem_url || '',
      time_complexity: prob.time_complexity || '',
      space_complexity: prob.space_complexity || '',
      notes: prob.notes || '',
      used_hint: prob.used_hint
    });
  }

  async function saveEditProblem(prob: DsaProblem) {
    if (!editDraft || !editDraft.title.trim()) {
      toast({ title: 'Problem title is required', tone: 'error' });
      return;
    }

    const rawUrl = editDraft.problem_url.trim();
    const safeUrl = rawUrl ? safeExternalUrl(rawUrl) : '';
    if (rawUrl && !safeUrl) {
      toast({ title: 'Invalid problem URL', description: 'Use a valid http:// or https:// URL.', tone: 'error' });
      return;
    }

    setSavingEdit(true);
    try {
      let sm2Patch: {
        repetitions?: number;
        interval_days?: number;
        ease_factor?: number;
        next_review_at?: string | null;
      } = {};

      if (!editDraft.used_hint) {
        sm2Patch = { repetitions: 0, interval_days: 0, next_review_at: null };
      } else if (!prob.used_hint || !prob.next_review_at) {
        const next = calculateNextReview(3, 0, 0, prob.ease_factor || 2.5);
        sm2Patch = {
          repetitions: next.repetitions,
          interval_days: next.intervalDays,
          ease_factor: next.easeFactor,
          next_review_at: next.nextReviewAt
        };
      }

      const { data, error } = await supabase
        .from('dsa_problems')
        .update({
          title: editDraft.title.trim(),
          topic: editDraft.topic,
          platform: editDraft.platform,
          difficulty: editDraft.difficulty,
          problem_url: safeUrl || '',
          time_complexity: editDraft.time_complexity.trim(),
          space_complexity: editDraft.space_complexity.trim(),
          notes: editDraft.notes.trim(),
          used_hint: editDraft.used_hint,
          ...sm2Patch
        })
        .eq('id', prob.id)
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not update problem', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setProblems(prev => prev.map(p => (p.id === prob.id ? (data as DsaProblem) : p)));
        setEditingId(null);
        setEditDraft(null);
        toast({ title: 'Problem updated', tone: 'success' });
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteProblem(prob: DsaProblem) {
    setDeletingId(prob.id);
    try {
      const { error } = await supabase.from('dsa_problems').delete().eq('id', prob.id);
      if (error) {
        toast({ title: 'Could not delete problem', description: error.message, tone: 'error' });
        return;
      }
      setProblems(prev => prev.filter(p => p.id !== prob.id));
      if (editingId === prob.id) {
        setEditingId(null);
        setEditDraft(null);
      }
      toast({ title: `Deleted ${prob.title}`, tone: 'info' });
    } finally {
      setDeletingId(null);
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 vyora-enter">
        <PageHeader
          eyebrow="Problem Solving & Retention"
          title="DSA & SM-2 Spaced Repetition"
          description="Sync live LeetCode and GitHub metrics, log solved problems, and re-solve hint-assisted problems on an automatic 3/7/21-day schedule."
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

        {loadError && (
          <ErrorBanner
            title="Could not load DSA log"
            message={loadError}
            onRetry={loadProblems}
          />
        )}

        {/* Top Split Strip: Progress Overview (5 cols) | External Profile Sync (7 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 border-b border-[var(--border)]">
          <div className="lg:col-span-5 lg:pr-6 lg:border-r lg:border-[var(--border)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">185-Problem Interview Target</span>
              <span className="font-mono tabular-nums text-[var(--accent)]">{targetProgress}%</span>
            </div>
            <div className="font-mono text-2xl font-semibold tabular-nums">
              {problems.length} <span className="text-sm font-normal text-[var(--text-muted)]">/ 185 solved</span>
            </div>
            <ProgressBar value={targetProgress} tone="accent" height="sm" />

            <div className="flex flex-wrap gap-1.5 pt-2">
              <button
                type="button"
                onClick={() => setTopicFilter('ALL')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  topicFilter === 'ALL'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                All ({problems.length})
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
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span>{t}</span>
                    <span className="font-mono tabular-nums text-[10px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">External Profile Sync</div>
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
                <Button type="button" onClick={syncExternalPlatforms} loading={syncing} className="w-full">
                  {!syncing && <RefreshCw className="w-3.5 h-3.5" />}
                  Sync
                </Button>
              </div>
            </div>

            {syncNotice && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
                  syncNotice.tone === 'error'
                    ? 'bg-[var(--error-soft)] border-error/30 text-[var(--error)]'
                    : syncNotice.tone === 'warning'
                      ? 'bg-[var(--warning-soft)] border-warning/30 text-[var(--warning)]'
                      : 'bg-[var(--success-soft)] border-success/30 text-[var(--success)]'
                }`}
              >
                {syncNotice.tone === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{syncNotice.text}</span>
              </div>
            )}

            {(lcStats || ghStats) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--border)] border border-[var(--border)] rounded-lg overflow-hidden">
                {lcStats && (
                  <>
                    <div className="p-3 bg-[var(--bg-secondary)]">
                      <div className="text-[11px] text-[var(--text-muted)]">LeetCode Total</div>
                      <div className="font-mono text-base font-semibold tabular-nums mt-0.5">{lcStats.total}</div>
                    </div>
                    <div className="p-3 bg-[var(--bg-secondary)]">
                      <div className="text-[11px] text-[var(--text-muted)]">E / M / H</div>
                      <div className="font-mono text-xs font-semibold tabular-nums text-[var(--success)] mt-1">
                        {lcStats.easy} / {lcStats.medium} / {lcStats.hard}
                      </div>
                    </div>
                  </>
                )}
                {ghStats && (
                  <>
                    <div className="p-3 bg-[var(--bg-secondary)]">
                      <div className="text-[11px] text-[var(--text-muted)]">GitHub Repos</div>
                      <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                        {ghStats.publicRepos}
                      </div>
                    </div>
                    <div className="p-3 bg-[var(--bg-secondary)]">
                      <div className="text-[11px] text-[var(--text-muted)]">Recent Pushes</div>
                      <div className="font-mono text-base font-semibold tabular-nums text-[var(--accent-secondary)] mt-0.5">
                        {ghStats.recentPushEvents}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Due for SM-2 Revision */}
        <section className="space-y-3 pb-6 border-b border-[var(--border)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Brain className="w-4 h-4 text-[var(--warning)]" />
              Due for Revision ({dueReviews.length})
            </h2>
            <span className="text-xs text-[var(--text-muted)]">SM-2 Spaced Repetition</span>
          </div>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : dueReviews.length === 0 ? (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg border border-[var(--border)] bg-secondary/40 text-xs text-[var(--text-secondary)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
              <span>
                All caught up — no problems due right now. Flag <strong className="text-[var(--text-primary)]">Hint (SM-2)</strong> when logging a problem to schedule follow-up reviews.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-secondary/50">
              {dueReviews.map(p => {
                const isRating = Boolean(ratingIds[p.id]);
                return (
                <div key={p.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-[var(--text-primary)]">{p.title}</span>
                    <Badge variant={difficultyBadge(p.difficulty)}>{p.difficulty}</Badge>
                    <span className="text-xs text-[var(--text-muted)]">{p.topic}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button type="button" size="sm" variant="danger" disabled={isRating} onClick={() => rateReview(p, 1)}>
                      Again (1d)
                    </Button>
                    <Button type="button" size="sm" variant="secondary" disabled={isRating} onClick={() => rateReview(p, 3)}>
                      Hard
                    </Button>
                    <Button type="button" size="sm" variant="secondary" disabled={isRating} onClick={() => rateReview(p, 4)}>
                      Good
                    </Button>
                    <Button type="button" size="sm" loading={isRating} disabled={isRating} onClick={() => rateReview(p, 5)}>
                      Mastered
                    </Button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Inline Problem Logger + Solved Data Table */}
        <section className="space-y-5">
          <form
            onSubmit={addProblem}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end p-4 rounded-xl border border-[var(--border)] bg-secondary/40"
          >
            <div className="lg:col-span-4">
              <FieldLabel htmlFor="dsa-title">Log Problem *</FieldLabel>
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
            <div className="lg:col-span-3">
              <FieldLabel htmlFor="dsa-plat">Platform</FieldLabel>
              <Select
                id="dsa-plat"
                value={platform}
                onChange={e => setPlatform(e.target.value as DsaProblem['platform'])}
              >
                <option value="leetcode">LeetCode</option>
                <option value="striver">Striver A2Z</option>
                <option value="codeforces">Codeforces</option>
                <option value="gfg">GeeksforGeeks</option>
                <option value="custom">Custom / Other</option>
              </Select>
            </div>

            <div className="lg:col-span-4">
              <FieldLabel htmlFor="dsa-url">Problem URL</FieldLabel>
              <Input
                id="dsa-url"
                type="url"
                value={problemUrl}
                onChange={e => setProblemUrl(e.target.value)}
                placeholder="https://leetcode.com/problems/..."
              />
            </div>
            <div className="lg:col-span-2">
              <FieldLabel htmlFor="dsa-time">Time</FieldLabel>
              <Input
                id="dsa-time"
                value={timeComplexity}
                onChange={e => setTimeComplexity(e.target.value)}
                placeholder="O(n)"
              />
            </div>
            <div className="lg:col-span-2">
              <FieldLabel htmlFor="dsa-space">Space</FieldLabel>
              <Input
                id="dsa-space"
                value={spaceComplexity}
                onChange={e => setSpaceComplexity(e.target.value)}
                placeholder="O(1)"
              />
            </div>
            <div className="lg:col-span-4">
              <FieldLabel htmlFor="dsa-notes">Notes</FieldLabel>
              <Input
                id="dsa-notes"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Key pattern or edge cases"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={usedHint}
                  onChange={e => setUsedHint(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Used hint — schedule SM-2 review</span>
              </label>
              <Button type="submit" loading={submitting}>
                <Plus className="w-3.5 h-3.5" /> Log Problem
              </Button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Problem Archive ({filteredProblems.length})
              </h2>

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
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !loadError && filteredProblems.length === 0 ? (
              <EmptyState
                icon={Terminal}
                title="No logged problems match"
                description={
                  problems.length === 0
                    ? 'Log your first solved problem above to start tracking topics and spaced repetition.'
                    : 'Clear your search or topic filters.'
                }
              />
            ) : (
              <div className="border border-[var(--border)] rounded-xl overflow-hidden bg-secondary/30">
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Problem</TableHead>
                      <TableHead>Topic</TableHead>
                      <TableHead>Difficulty</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Next Review</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {filteredProblems.map(p => {
                      const safeUrl = safeExternalUrl(p.problem_url);
                      const isEditing = editingId === p.id && editDraft !== null;
                      if (isEditing && editDraft) {
                        return (
                          <TableRow key={p.id}>
                            <TableCell colSpan={6} className="bg-canvas/70">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end py-1">
                                <div className="lg:col-span-4">
                                  <FieldLabel htmlFor={`edit-title-${p.id}`}>Title</FieldLabel>
                                  <Input
                                    id={`edit-title-${p.id}`}
                                    value={editDraft.title}
                                    onChange={e => setEditDraft(d => (d ? { ...d, title: e.target.value } : d))}
                                  />
                                </div>
                                <div className="lg:col-span-3">
                                  <FieldLabel htmlFor={`edit-topic-${p.id}`}>Topic</FieldLabel>
                                  <Select
                                    id={`edit-topic-${p.id}`}
                                    value={editDraft.topic}
                                    onChange={e => setEditDraft(d => (d ? { ...d, topic: e.target.value } : d))}
                                  >
                                    {TOPICS.map(t => (
                                      <option key={t} value={t}>
                                        {t}
                                      </option>
                                    ))}
                                  </Select>
                                </div>
                                <div className="lg:col-span-2">
                                  <FieldLabel htmlFor={`edit-diff-${p.id}`}>Difficulty</FieldLabel>
                                  <Select
                                    id={`edit-diff-${p.id}`}
                                    value={editDraft.difficulty}
                                    onChange={e =>
                                      setEditDraft(d =>
                                        d ? { ...d, difficulty: e.target.value as 'easy' | 'medium' | 'hard' } : d
                                      )
                                    }
                                  >
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                  </Select>
                                </div>
                                <div className="lg:col-span-3">
                                  <FieldLabel htmlFor={`edit-plat-${p.id}`}>Platform</FieldLabel>
                                  <Select
                                    id={`edit-plat-${p.id}`}
                                    value={editDraft.platform}
                                    onChange={e =>
                                      setEditDraft(d =>
                                        d ? { ...d, platform: e.target.value as DsaProblem['platform'] } : d
                                      )
                                    }
                                  >
                                    <option value="leetcode">LeetCode</option>
                                    <option value="striver">Striver A2Z</option>
                                    <option value="codeforces">Codeforces</option>
                                    <option value="gfg">GeeksforGeeks</option>
                                    <option value="custom">Custom</option>
                                  </Select>
                                </div>
                                <div className="lg:col-span-4">
                                  <FieldLabel htmlFor={`edit-url-${p.id}`}>URL</FieldLabel>
                                  <Input
                                    id={`edit-url-${p.id}`}
                                    type="url"
                                    value={editDraft.problem_url}
                                    onChange={e =>
                                      setEditDraft(d => (d ? { ...d, problem_url: e.target.value } : d))
                                    }
                                  />
                                </div>
                                <div className="lg:col-span-2">
                                  <FieldLabel htmlFor={`edit-time-${p.id}`}>Time</FieldLabel>
                                  <Input
                                    id={`edit-time-${p.id}`}
                                    value={editDraft.time_complexity}
                                    onChange={e =>
                                      setEditDraft(d => (d ? { ...d, time_complexity: e.target.value } : d))
                                    }
                                  />
                                </div>
                                <div className="lg:col-span-2">
                                  <FieldLabel htmlFor={`edit-space-${p.id}`}>Space</FieldLabel>
                                  <Input
                                    id={`edit-space-${p.id}`}
                                    value={editDraft.space_complexity}
                                    onChange={e =>
                                      setEditDraft(d => (d ? { ...d, space_complexity: e.target.value } : d))
                                    }
                                  />
                                </div>
                                <div className="lg:col-span-4">
                                  <FieldLabel htmlFor={`edit-notes-${p.id}`}>Notes</FieldLabel>
                                  <Input
                                    id={`edit-notes-${p.id}`}
                                    value={editDraft.notes}
                                    onChange={e => setEditDraft(d => (d ? { ...d, notes: e.target.value } : d))}
                                  />
                                </div>
                                <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={editDraft.used_hint}
                                      onChange={e =>
                                        setEditDraft(d => (d ? { ...d, used_hint: e.target.checked } : d))
                                      }
                                      className="accent-[var(--accent)]"
                                    />
                                    <span>Hint (SM-2 revision active)</span>
                                  </label>
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditDraft(null);
                                      }}
                                    >
                                      <X className="w-3.5 h-3.5" /> Cancel
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      loading={savingEdit}
                                      onClick={() => saveEditProblem(p)}
                                    >
                                      <Check className="w-3.5 h-3.5" /> Save
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">
                            <div className="flex flex-wrap items-center gap-2">
                              {safeUrl ? (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 hover:text-[var(--accent)] transition-colors"
                                >
                                  <span>{p.title}</span>
                                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                                </a>
                              ) : (
                                <span>{p.title}</span>
                              )}
                              <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                                {p.platform}
                              </span>
                            </div>
                            {(p.time_complexity || p.space_complexity || p.notes) && (
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-muted)]">
                                {p.time_complexity && (
                                  <span className="font-mono">T: {p.time_complexity}</span>
                                )}
                                {p.space_complexity && (
                                  <span className="font-mono">S: {p.space_complexity}</span>
                                )}
                                {p.notes && <span className="truncate max-w-xs">{p.notes}</span>}
                              </div>
                            )}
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
                            {p.used_hint && p.next_review_at
                              ? new Date(p.next_review_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric'
                                })
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => startEditProblem(p)}
                                aria-label={`Edit ${p.title}`}
                              >
                                <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                loading={deletingId === p.id}
                                onClick={() => deleteProblem(p)}
                                aria-label={`Delete ${p.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-[var(--text-muted)] hover:text-[var(--error)]" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
