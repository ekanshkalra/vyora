'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { calculateNextReview } from '@/lib/sm2';
import type { DsaProblem } from '@/types/database';
import { RefreshCw, Brain, Plus } from 'lucide-react';

const TOPICS = [
  'Arrays & Strings', 'Hashing & Two Pointers', 'Binary Search & Sorting',
  'Recursion & Backtracking', 'Linked Lists', 'Stacks & Queues',
  'Trees & BSTs', 'Heaps', 'Graphs', 'Dynamic Programming'
];

export default function DsaQueuePage() {
  const supabase = useMemo(() => createClient(), []);
  const [problems, setProblems] = useState<DsaProblem[]>([]);
  const [lcUser, setLcUser] = useState('');
  const [ghUser, setGhUser] = useState('');
  const [lcStats, setLcStats] = useState<{ total: number; easy: number; medium: number; hard: number } | null>(null);
  const [ghStats, setGhStats] = useState<{ publicRepos: number; recentPushEvents: number } | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Add form
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [usedHint, setUsedHint] = useState(true);

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: probs }, { data: prof }] = await Promise.all([
      supabase.from('dsa_problems').select('*').eq('user_id', user.id).order('solved_at', { ascending: false }),
      supabase.from('profiles').select('leetcode_username, github_username').eq('id', user.id).single()
    ]);
    setProblems((probs || []) as DsaProblem[]);
    if (prof?.leetcode_username) setLcUser(prof.leetcode_username);
    if (prof?.github_username) setGhUser(prof.github_username);
  }

  useEffect(() => { loadData(); }, []);

  async function syncExternalPlatforms() {
    setSyncing(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase.from('profiles').update({
        leetcode_username: lcUser.trim(),
        github_username: ghUser.trim()
      }).eq('id', user.id);
    }
    if (lcUser.trim()) {
      const r = await fetch(`/api/sync/leetcode?username=${encodeURIComponent(lcUser.trim())}`);
      if (r.ok) setLcStats(await r.json());
    }
    if (ghUser.trim()) {
      const r = await fetch(`/api/sync/github?username=${encodeURIComponent(ghUser.trim())}`);
      if (r.ok) setGhStats(await r.json());
    }
    setSyncing(false);
  }

  async function addProblem(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !title.trim()) return;

    const firstReview = usedHint ? calculateNextReview(3, 0, 0, 2.5) : null;
    const { data } = await supabase.from('dsa_problems').insert({
      user_id: user.id,
      title: title.trim(),
      topic,
      difficulty,
      used_hint: usedHint,
      interval_days: firstReview?.intervalDays || 0,
      ease_factor: firstReview?.easeFactor || 2.5,
      repetitions: 0,
      next_review_at: firstReview?.nextReviewAt || null
    }).select().single();

    if (data) {
      setProblems(prev => [data as DsaProblem, ...prev]);
      setTitle('');
    }
  }

  async function rateReview(prob: DsaProblem, quality: 1 | 3 | 4 | 5) {
    const next = calculateNextReview(quality, prob.repetitions, prob.interval_days, prob.ease_factor);
    const { data } = await supabase.from('dsa_problems').update({
      repetitions: next.repetitions,
      interval_days: next.intervalDays,
      ease_factor: next.easeFactor,
      next_review_at: next.nextReviewAt,
      used_hint: quality < 5
    }).eq('id', prob.id).select().single();

    if (data) {
      setProblems(prev => prev.map(p => (p.id === prob.id ? (data as DsaProblem) : p)));
    }
  }

  const now = new Date();
  const dueReviews = problems.filter(p => p.used_hint && (!p.next_review_at || new Date(p.next_review_at) <= now));

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">DSA Spaced-Repetition &amp; Platform Sync</h1>
          <p className="text-sm text-slate-400">Pull live LeetCode &amp; GitHub metrics and re-solve hint-assisted problems on an automatic 3/7/21-day schedule.</p>
        </div>

        {/* External Platform Sync */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] text-slate-400 mb-1">LeetCode Username</label>
              <input value={lcUser} onChange={e => setLcUser(e.target.value)} placeholder="e.g. ekansh_dev" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] text-slate-400 mb-1">GitHub Username</label>
              <input value={ghUser} onChange={e => setGhUser(e.target.value)} placeholder="e.g. ekanshkalra" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={syncExternalPlatforms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-500 text-white transition"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing...' : 'Sync Profiles'}
            </button>
          </div>
          {(lcStats || ghStats) && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {lcStats && (
                <>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><span className="text-slate-400">LeetCode Total</span><div className="text-lg font-bold text-white">{lcStats.total}</div></div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><span className="text-slate-400">E / M / H</span><div className="text-sm font-mono font-bold text-emerald-300 mt-1">{lcStats.easy} / {lcStats.medium} / {lcStats.hard}</div></div>
                </>
              )}
              {ghStats && (
                <>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><span className="text-slate-400">GitHub Public Repos</span><div className="text-lg font-bold text-white">{ghStats.publicRepos}</div></div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><span className="text-slate-400">Recent Push Events</span><div className="text-lg font-bold text-sky-400">{ghStats.recentPushEvents}</div></div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Due for SM-2 Revision Today */}
        <div className="glass-card rounded-2xl p-5 border-l-4 border-l-amber-400 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white flex items-center gap-2"><Brain className="w-4 h-4 text-amber-400" /> Due for Revision ({dueReviews.length})</h2>
            <span className="text-xs text-slate-400">SM-2 Spaced Repetition</span>
          </div>
          {dueReviews.length === 0 ? (
            <p className="text-xs text-slate-400">All caught up! Flag any problem with &ldquo;Used Hint&rdquo; below to schedule automatic reviews.</p>
          ) : (
            <div className="space-y-2">
              {dueReviews.map(p => (
                <div key={p.id} className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white">{p.title}</span>
                    <span className="text-slate-400 ml-2">· {p.topic} ({p.difficulty})</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => rateReview(p, 1)} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-semibold">Again (1d)</button>
                    <button type="button" onClick={() => rateReview(p, 3)} className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-semibold">Hard</button>
                    <button type="button" onClick={() => rateReview(p, 4)} className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 font-semibold">Good</button>
                    <button type="button" onClick={() => rateReview(p, 5)} className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold">Mastered</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Log New Problem */}
        <form onSubmit={addProblem} className="glass-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Problem title (e.g. LRU Cache)" className="lg:col-span-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          <select value={topic} onChange={e => setTopic(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
            {TOPICS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={difficulty} onChange={e => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" checked={usedHint} onChange={e => setUsedHint(e.target.checked)} className="accent-amber-400" /> Used Hint (SM-2)
          </label>
          <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white">
            <Plus className="w-4 h-4" /> Log
          </button>
        </form>
      </main>
    </div>
  );
}
