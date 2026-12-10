'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { Profile } from '@/types/database';

interface ResourceSummary {
  id?: string;
  title: string;
  url: string;
  resource_type?: string;
}

interface ResourceProgressRow {
  progress_pct: number;
  visits_count: number;
  resume_note: string;
  last_opened_at: string | null;
  resources: ResourceSummary | ResourceSummary[] | null;
}

interface ResourceHistoryRow {
  action: string;
  progress_pct: number;
  source: string;
  created_at: string;
  resources: ResourceSummary | ResourceSummary[] | null;
}

function unwrapResource(res: ResourceSummary | ResourceSummary[] | null | undefined): ResourceSummary | null {
  if (!res) return null;
  return Array.isArray(res) ? res[0] ?? null : res;
}

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [completedNodes, setCompletedNodes] = useState(0);
  const [dsaCount, setDsaCount] = useState(0);
  const [resProg, setResProg] = useState<ResourceProgressRow[]>([]);
  const [history, setHistory] = useState<ResourceHistoryRow[]>([]);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;

      if (!session?.user) {
        router.replace('/');
        return;
      }

      const userId = session.user.id;
      const [
        { data: prof },
        { count: roadmapCompletedCount },
        { data: resourceProgress },
        { data: resourceHistory },
        { count: dsaSolvedCount }
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        supabase
          .from('user_roadmap_progress')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .in('status', ['completed', 'skipped']),
        supabase
          .from('user_resource_progress')
          .select('progress_pct, visits_count, resume_note, last_opened_at, resources(id, title, url, resource_type)')
          .eq('user_id', userId)
          .order('last_opened_at', { ascending: false })
          .limit(4),
        supabase
          .from('resource_history')
          .select('action, progress_pct, source, created_at, resources(title, url)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(8),
        supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', userId)
      ]);

      if (!active) return;

      const typedProfile = (prof as Profile | null) ?? null;
      if (typedProfile && !typedProfile.onboarding_completed) {
        router.replace('/onboarding');
        return;
      }

      setProfile(typedProfile);
      setCompletedNodes(roadmapCompletedCount || 0);
      setResProg((resourceProgress || []) as ResourceProgressRow[]);
      setHistory((resourceHistory || []) as ResourceHistoryRow[]);
      setDsaCount(dsaSolvedCount || 0);
      setLoading(false);
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  const totalStudyHrs = ((profile?.total_study_minutes || 0) / 60).toFixed(1);

  return (
    <div className="min-h-screen">
      <Navbar handle={profile?.handle} streakDays={profile?.streak_days} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            {loading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-3.5 w-44 rounded bg-slate-800" />
                <div className="h-8 w-64 rounded-xl bg-slate-800/90" />
              </div>
            ) : (
              <>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {profile?.college || 'VYORA'} · Year {profile?.current_year || 1} {profile?.branch}
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  Welcome back, {profile?.full_name || profile?.handle}
                </h1>
              </>
            )}
          </div>
          {profile?.handle && (
            <Link
              href={`/u/${profile.handle}`}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 self-start"
            >
              View Public Profile /u/{profile.handle} ↗
            </Link>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Roadmap Milestones</div>
            {loading ? (
              <div className="h-7 w-14 rounded-lg bg-slate-800 animate-pulse mt-1.5" />
            ) : (
              <div className="text-2xl font-extrabold text-white mt-1">{completedNodes}</div>
            )}
            <div className="text-xs text-emerald-400 mt-1">Completed &amp; auto-skipped</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">DSA Solved</div>
            {loading ? (
              <div className="h-7 w-14 rounded-lg bg-slate-800 animate-pulse mt-1.5" />
            ) : (
              <div className="text-2xl font-extrabold text-white mt-1">{dsaCount}</div>
            )}
            <div className="text-xs text-sky-400 mt-1">Synced + SM-2 queue</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Focus Time Logged</div>
            {loading ? (
              <div className="h-7 w-16 rounded-lg bg-slate-800 animate-pulse mt-1.5" />
            ) : (
              <div className="text-2xl font-extrabold text-white mt-1">{totalStudyHrs}h</div>
            )}
            <div className="text-xs text-amber-400 mt-1">{profile?.streak_days || 0}-day active streak</div>
          </div>
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs text-slate-400">Chrome Extension Key</div>
            {loading ? (
              <div className="h-5 w-full rounded bg-slate-800 animate-pulse mt-2" />
            ) : (
              <div className="text-xs font-mono text-emerald-300 mt-2 truncate">{profile?.extension_api_key}</div>
            )}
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
              {loading ? (
                [0, 1].map(i => (
                  <div key={i} className="h-24 rounded-xl bg-slate-900/80 border border-slate-800 animate-pulse" />
                ))
              ) : resProg.length === 0 ? (
                <p className="text-xs text-slate-400 col-span-full py-6 text-center">
                  Open a playlist or doc in My Library to see live YouTube-style progress cards here.
                </p>
              ) : (
                resProg.map((row, idx) => {
                  const res = unwrapResource(row.resources);
                  return (
                    <a
                      key={res?.id || idx}
                      href={res?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between hover:border-emerald-500/40 transition"
                    >
                      <div className="p-3.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="uppercase font-bold text-rose-300">{res?.resource_type}</span>
                          <span className="font-mono">{row.visits_count} clicks · {row.progress_pct}%</span>
                        </div>
                        <div className="font-bold text-sm text-white mt-1 line-clamp-1">{res?.title}</div>
                        <div className="text-xs text-slate-400 mt-1 truncate">{row.resume_note || 'Click to resume'}</div>
                      </div>
                      <div className="h-1.5 bg-slate-800 w-full">
                        <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${row.progress_pct}%` }} />
                      </div>
                    </a>
                  );
                })
              )}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-white">Recent Watch &amp; Link History</h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {loading ? (
                [0, 1, 2, 3].map(i => (
                  <div key={i} className="h-12 rounded-xl bg-slate-900/70 border border-slate-800 animate-pulse" />
                ))
              ) : history.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No activity logged yet.</p>
              ) : (
                history.map((h, i) => {
                  const res = unwrapResource(h.resources);
                  return (
                    <div key={i} className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs flex justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-200 truncate">{res?.title}</div>
                        <div className="text-[11px] text-slate-400">{h.action} ({h.source})</div>
                      </div>
                      <span className="font-mono text-emerald-400 shrink-0">{h.progress_pct}%</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
