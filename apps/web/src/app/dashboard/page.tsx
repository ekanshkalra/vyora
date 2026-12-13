'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonVariants } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { safeExternalUrl } from '@/lib/url';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  ArrowUpRight,
  Check,
  Copy,
  Pause,
  Play,
  RotateCcw,
  BookmarkPlus,
  History,
  Timer,
  Flame
} from 'lucide-react';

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

interface StudySessionRow {
  duration_minutes: number;
  logged_at: string;
}

type TrackFilter = 'all' | 'in_progress' | 'completed';

const PRESET_MINUTES = [20, 25, 45] as const;

function unwrapResource(res: ResourceSummary | ResourceSummary[] | null | undefined): ResourceSummary | null {
  if (!res) return null;
  return Array.isArray(res) ? res[0] ?? null : res;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function maskApiKey(key?: string): string {
  if (!key) return '••••••••••••';
  if (key.length <= 10) return '••••••••••••';
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function CadenceTooltip({
  active,
  payload
}: {
  active?: boolean;
  payload?: Array<{ payload: { shortDate: string; hours: number; minutes: number } }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 py-2 shadow-[var(--shadow-popover)] text-xs">
      <div className="font-medium text-[var(--text-primary)]">{point.shortDate}</div>
      <div className="font-mono tabular-nums text-[var(--text-secondary)] mt-0.5">
        {point.hours.toFixed(1)}h ({point.minutes}m)
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { toast } = useToast();
  const {
    session,
    identity,
    profile,
    authChecked,
    loading: profileLoading,
    error: profileError,
    refreshProfile,
    patchProfile
  } = useProfile();

  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [completedNodes, setCompletedNodes] = useState(0);
  const [totalNodes, setTotalNodes] = useState(0);
  const [dsaCount, setDsaCount] = useState(0);
  const [resProg, setResProg] = useState<ResourceProgressRow[]>([]);
  const [history, setHistory] = useState<ResourceHistoryRow[]>([]);
  const [sessions, setSessions] = useState<StudySessionRow[]>([]);
  const [lastExtensionSync, setLastExtensionSync] = useState<string | null>(null);

  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [copiedKey, setCopiedKey] = useState(false);

  // Deadline-based Focus Sprint Timer with completion guard (prevents drift and duplicate writes)
  const [presetMins, setPresetMins] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [savingSprint, setSavingSprint] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const completingSprintRef = useRef(false);
  const activePresetMinsRef = useRef<number>(25);
  const logStudyMinutesRef = useRef<(minutesToLog: number) => Promise<void>>(async () => {});

  activePresetMinsRef.current = presetMins;

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  useEffect(() => {
    if (profile && !profile.onboarding_completed) {
      router.replace('/onboarding');
    }
  }, [profile, router]);

  const loadDashboardData = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;

    setDataLoading(true);
    setDataError(null);

    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setHours(0, 0, 0, 0);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);

    try {
      const [
        userProgressRes,
        officialRoadmapRes,
        resourceProgressRes,
        resourceHistoryRes,
        extensionHistoryRes,
        dsaSolvedRes,
        studySessionsRes
      ] = await Promise.all([
        supabase
          .from('user_roadmap_progress')
          .select('roadmap_id, node_id, status, updated_at')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('roadmaps')
          .select('id')
          .eq('is_official', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('user_resource_progress')
          .select('progress_pct, visits_count, resume_note, last_opened_at, resources(id, title, url, resource_type)')
          .eq('user_id', userId)
          .order('last_opened_at', { ascending: false })
          .limit(16),
        supabase
          .from('resource_history')
          .select('action, progress_pct, source, created_at, resources(title, url)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(8),
        supabase
          .from('resource_history')
          .select('created_at')
          .eq('user_id', userId)
          .eq('source', 'extension')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase
          .from('study_sessions')
          .select('duration_minutes, logged_at')
          .eq('user_id', userId)
          .gte('logged_at', fourteenDaysAgo.toISOString())
      ]);

      const firstErr =
        userProgressRes.error ||
        officialRoadmapRes.error ||
        resourceProgressRes.error ||
        resourceHistoryRes.error ||
        extensionHistoryRes.error ||
        dsaSolvedRes.error ||
        studySessionsRes.error;

      if (firstErr) {
        setDataError(firstErr.message || 'Failed to load dashboard telemetry.');
        setDataLoading(false);
        return;
      }

      // Resolve active roadmap ID accurately (BUG-02 fix: never hardcode Math.max(14, Math.min(x, 14)))
      const progressRows = (userProgressRes.data || []) as {
        roadmap_id: string;
        node_id: string;
        status: string;
      }[];
      const activeRoadmapId =
        progressRows[0]?.roadmap_id || officialRoadmapRes.data?.id || null;

      let activeTotal = 0;
      let activeCompleted = 0;

      if (activeRoadmapId) {
        const { count: roadmapNodesCount, error: nodesCountErr } = await supabase
          .from('roadmap_nodes')
          .select('id', { count: 'exact', head: true })
          .eq('roadmap_id', activeRoadmapId);

        if (nodesCountErr) {
          setDataError(nodesCountErr.message);
          setDataLoading(false);
          return;
        }

        activeTotal = roadmapNodesCount || 0;
        activeCompleted = progressRows.filter(
          r => r.roadmap_id === activeRoadmapId && (r.status === 'completed' || r.status === 'skipped')
        ).length;
      }

      setTotalNodes(activeTotal);
      setCompletedNodes(activeCompleted);
      setResProg((resourceProgressRes.data || []) as ResourceProgressRow[]);
      setHistory((resourceHistoryRes.data || []) as ResourceHistoryRow[]);
      setLastExtensionSync(extensionHistoryRes.data?.created_at || null);
      setDsaCount(dsaSolvedRes.count || 0);
      setSessions((studySessionsRes.data || []) as StudySessionRow[]);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Network error loading dashboard.');
    } finally {
      setDataLoading(false);
    }
  }, [session?.user?.id, supabase]);

  useEffect(() => {
    if (session?.user?.id) {
      loadDashboardData();
    }
  }, [loadDashboardData, session?.user?.id]);

  const logStudyMinutes = useCallback(
    async (minutesToLog: number) => {
      const userId = session?.user?.id;
      if (!userId || minutesToLog < 1) {
        completingSprintRef.current = false;
        return;
      }

      setSavingSprint(true);
      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = toLocalDateKey(now);

      try {
        const { data, error: rpcErr } = await supabase.rpc('log_focus_session', {
          p_duration_minutes: minutesToLog,
          p_local_date: todayKey,
          p_track_label: 'Focus Sprint'
        });

        if (rpcErr) {
          toast({ title: 'Could not log focus session', description: rpcErr.message, tone: 'error' });
          return;
        }

        const updatedRow = Array.isArray(data) ? data[0] : data;
        if (updatedRow) {
          patchProfile(prev => ({
            ...prev,
            streak_days: updatedRow.streak_days,
            total_study_minutes: updatedRow.total_study_minutes,
            last_active_date: updatedRow.last_active_date
          }));
        }

        setSessions(prev => [...prev, { duration_minutes: minutesToLog, logged_at: nowIso }]);
        toast({
          title: `${minutesToLog}m focus session logged`,
          description: 'Added to your Study Cadence, focus total, and streak.',
          tone: 'success'
        });
      } finally {
        completingSprintRef.current = false;
        setSavingSprint(false);
      }
    },
    [patchProfile, session?.user?.id, supabase, toast]
  );

  logStudyMinutesRef.current = logStudyMinutes;

  // Deadline-driven tick — zero side effects inside state updater functions
  useEffect(() => {
    if (!timerRunning || !deadlineRef.current) return;

    const id = window.setInterval(() => {
      const deadline = deadlineRef.current;
      if (!deadline) return;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (remaining <= 0) {
        window.clearInterval(id);
        deadlineRef.current = null;
        setSecondsLeft(0);
        setTimerRunning(false);
        if (!completingSprintRef.current) {
          completingSprintRef.current = true;
          void logStudyMinutesRef.current(activePresetMinsRef.current);
        }
      } else {
        setSecondsLeft(prev => (prev === remaining ? prev : remaining));
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [timerRunning]);

  async function copyExtensionKey() {
    if (!profile?.extension_api_key) return;
    try {
      await navigator.clipboard.writeText(profile.extension_api_key);
      setCopiedKey(true);
      toast({ title: 'Extension key copied', tone: 'success' });
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      toast({ title: 'Could not copy key', description: 'Copy it manually from Settings.', tone: 'error' });
    }
  }

  function selectPreset(mins: number) {
    deadlineRef.current = null;
    completingSprintRef.current = false;
    setTimerRunning(false);
    setPresetMins(mins);
    setSecondsLeft(mins * 60);
  }

  function resetTimer() {
    deadlineRef.current = null;
    completingSprintRef.current = false;
    setTimerRunning(false);
    setSecondsLeft(presetMins * 60);
  }

  function toggleTimer() {
    if (timerRunning) {
      const remaining = deadlineRef.current
        ? Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000))
        : secondsLeft;
      deadlineRef.current = null;
      setTimerRunning(false);
      setSecondsLeft(remaining);
      return;
    }

    const baseSecs = secondsLeft === 0 ? presetMins * 60 : secondsLeft;
    completingSprintRef.current = false;
    if (secondsLeft === 0) setSecondsLeft(baseSecs);
    deadlineRef.current = Date.now() + baseSecs * 1000;
    setTimerRunning(true);
  }

  const totalStudyHrs = ((profile?.total_study_minutes || 0) / 60).toFixed(1);
  const milestonePct = totalNodes > 0 ? Math.min(100, Math.round((completedNodes / totalNodes) * 100)) : 0;
  const dsaPct = Math.min(100, Math.round((dsaCount / 185) * 100));

  const { cadenceData, cadenceTotalHrs, cadenceTotalMins, minutesByDate } = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of sessions) {
      const key = toLocalDateKey(new Date(s.logged_at));
      map[key] = (map[key] || 0) + (s.duration_minutes || 0);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list: { key: string; shortDate: string; axisLabel: string; hours: number; minutes: number }[] = [];
    let totalMins = 0;

    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toLocalDateKey(d);
      const mins = map[key] || 0;
      const hrs = Number((mins / 60).toFixed(2));
      totalMins += mins;
      list.push({
        key,
        shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        axisLabel: offset === 0 ? 'Today' : offset % 3 === 0 ? String(d.getDate()) : '',
        hours: hrs,
        minutes: mins
      });
    }

    return {
      cadenceData: list,
      cadenceTotalHrs: (totalMins / 60).toFixed(1),
      cadenceTotalMins: totalMins,
      minutesByDate: map
    };
  }, [sessions]);

  const { weekDays, activeDaysCount } = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const todayKey = toLocalDateKey(now);
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);

    const days = labels.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = toLocalDateKey(d);
      const hasSession = (minutesByDate[key] || 0) > 0 || profile?.last_active_date === key;
      return {
        label,
        dateNum: d.getDate(),
        key,
        isToday: key === todayKey,
        active: hasSession
      };
    });

    return {
      weekDays: days,
      activeDaysCount: days.filter(d => d.active).length
    };
  }, [minutesByDate, profile?.last_active_date]);

  const readinessBreakdown = useMemo(() => {
    const roadmapScore = totalNodes > 0 ? Math.min(100, Math.round((completedNodes / totalNodes) * 100)) : 0;
    const dsaScore = Math.min(100, Math.round((dsaCount / 185) * 100));
    const consistencyScore = Math.min(100, Math.round((Number(totalStudyHrs) / 30) * 100));
    const overall = Math.min(100, Math.round(roadmapScore * 0.4 + dsaScore * 0.4 + consistencyScore * 0.2));
    return { overall, roadmapScore, dsaScore, consistencyScore };
  }, [completedNodes, dsaCount, totalNodes, totalStudyHrs]);

  const filteredTracks = useMemo(() => {
    if (trackFilter === 'in_progress') return resProg.filter(r => r.progress_pct > 0 && r.progress_pct < 100);
    if (trackFilter === 'completed') return resProg.filter(r => r.progress_pct >= 100);
    return resProg;
  }, [resProg, trackFilter]);

  const inProgressCount = resProg.filter(r => r.progress_pct > 0 && r.progress_pct < 100).length;
  const completedTrackCount = resProg.filter(r => r.progress_pct >= 100).length;

  const welcomeName = profile?.full_name || profile?.handle || identity?.displayName || 'Workspace';

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 vyora-enter">
        <PageHeader
          eyebrow={
            profile
              ? `${profile.college || 'VYORA Workspace'} · Year ${profile.current_year || 1} · ${profile.branch || 'Engineering'}`
              : 'Workspace Overview'
          }
          title={profileLoading && !identity ? 'Loading overview...' : `Welcome back, ${welcomeName}`}
          description="Monitor your active roadmap milestones, DSA revision pace, resource progress, and weekly study rhythm."
          actions={
            <>
              {profile?.handle && (
                <Link
                  href={`/u/${profile.handle}`}
                  className={buttonVariants({ variant: 'secondary', size: 'md' })}
                >
                  Public Profile
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
              <Link href="/roadmaps" className={buttonVariants({ variant: 'primary', size: 'md' })}>
                Open Roadmap
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </>
          }
        />

        {profileError && (
          <ErrorBanner
            title="Profile failed to load"
            message={profileError}
            onRetry={() => refreshProfile(true)}
          />
        )}

        {dataError && (
          <ErrorBanner
            title="Dashboard metrics could not be loaded"
            message={dataError}
            onRetry={loadDashboardData}
          />
        )}

        {/* Compact Hairline-Separated Metric Strip (gap-px grid works cleanly at 1, 2, and 4 cols) */}
        <section
          aria-label="Key progress statistics"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden"
        >
          <Link href="/roadmaps" className="p-4 sm:p-5 bg-[var(--bg-secondary)] hover:bg-[var(--bg-elevated)] transition-colors flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Roadmap Milestones</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </div>
            {dataLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums">
                  {completedNodes}
                  <span className="text-sm font-normal text-[var(--text-muted)]"> / {totalNodes}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--success)]">{milestonePct}%</span>
              </div>
            )}
            <ProgressBar value={dataLoading ? 0 : milestonePct} tone="success" height="xs" />
          </Link>

          <Link href="/dsa" className="p-4 sm:p-5 bg-[var(--bg-secondary)] hover:bg-[var(--bg-elevated)] transition-colors flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>DSA Solved</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </div>
            {dataLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums">
                  {dsaCount}
                  <span className="text-sm font-normal text-[var(--text-muted)]"> / 185</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--accent)]">{dsaPct}%</span>
              </div>
            )}
            <ProgressBar value={dataLoading ? 0 : dsaPct} tone="accent" height="xs" />
          </Link>

          <div className="p-4 sm:p-5 bg-[var(--bg-secondary)] flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Focus Time</span>
              <Badge variant="warning">
                <Flame className="w-3 h-3" /> {profile?.streak_days || 0}d streak
              </Badge>
            </div>
            {profileLoading && !profile ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="font-mono text-2xl font-semibold tabular-nums">{totalStudyHrs}h</div>
            )}
            <div className="text-xs text-[var(--text-muted)]">
              Goal: <span className="font-mono tabular-nums">{profile?.daily_minutes || 150}m/day</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-[var(--bg-secondary)] flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Extension Sync</span>
              {!profile?.extension_api_key ? (
                <Badge variant="neutral">Not synced</Badge>
              ) : lastExtensionSync ? (
                <Badge variant="success">Synced</Badge>
              ) : (
                <Badge variant="warning">Configured</Badge>
              )}
            </div>
            {profileLoading && !profile ? (
              <Skeleton className="h-6 w-full" />
            ) : (
              <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)] truncate">
                {maskApiKey(profile?.extension_api_key)}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={copyExtensionKey}
                disabled={!profile?.extension_api_key}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent)] disabled:opacity-50"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
                {copiedKey ? 'Copied' : 'Copy key'}
              </button>
              <Link href="/settings" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                Settings
              </Link>
            </div>
          </div>
        </section>

        {/* Main Editorial Split Layout: Left Primary Workspace (8 cols) | Right Sidebar Rail (4 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-0">
          {/* Left Primary Column */}
          <div className="lg:col-span-8 lg:pr-8 lg:border-r lg:border-[var(--border)] space-y-8">
            {/* Study Cadence Chart */}
            <div className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Study Cadence</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Daily focus hours logged over the past 14 days
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                    {dataLoading ? '—' : cadenceTotalMins > 0 && cadenceTotalMins < 6 ? `${cadenceTotalMins}m` : `${cadenceTotalHrs}h`}
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)]">14-day total</span>
                </div>
              </div>

              {dataLoading ? (
                <Skeleton className="h-52 w-full" />
              ) : cadenceTotalMins === 0 ? (
                <EmptyState
                  icon={Timer}
                  title="No focus sessions logged in the last 14 days"
                  description="Start a Focus Sprint on the right to begin recording your study cadence."
                />
              ) : (
                <div className="h-52 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cadenceData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="axisLabel"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      />
                      <YAxis
                        width={32}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        tickFormatter={(v: number) => `${v}h`}
                      />
                      <RechartsTooltip content={<CadenceTooltip />} cursor={{ fill: 'var(--bg-elevated)' }} />
                      <Bar dataKey="hours" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Active Learning Tracks — Structured List (NOT Card Grid) */}
            <div className="pt-6 border-t border-[var(--border)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Active Learning Tracks</h2>
                  <Link
                    href="/library"
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Library <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>

                <SegmentedTabs
                  value={trackFilter}
                  onChange={setTrackFilter}
                  options={[
                    { value: 'all', label: 'All', count: resProg.length },
                    { value: 'in_progress', label: 'In Progress', count: inProgressCount },
                    { value: 'completed', label: 'Done', count: completedTrackCount }
                  ]}
                />
              </div>

              {dataLoading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2].map(i => (
                    <Skeleton key={i} className="h-14 w-full" />
                  ))}
                </div>
              ) : filteredTracks.length === 0 ? (
                <EmptyState
                  icon={BookmarkPlus}
                  title="No tracks in this view"
                  description={
                    resProg.length === 0
                      ? 'Open a resource in Library to see live progress tracking here.'
                      : 'Switch filter tabs or open another track in Library.'
                  }
                  action={
                    <Link href="/library" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                      Open Library <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {filteredTracks.slice(0, 6).map((row, idx) => {
                    const res = unwrapResource(row.resources);
                    const safeUrl = safeExternalUrl(res?.url);
                    const content = (
                      <>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Badge variant="neutral">{res?.resource_type || 'track'}</Badge>
                            <span className="text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate">
                              {res?.title}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {row.resume_note || `${row.visits_count} opens logged`}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 sm:w-52 shrink-0">
                          <ProgressBar
                            value={row.progress_pct}
                            tone={row.progress_pct >= 100 ? 'success' : 'accent'}
                            height="xs"
                          />
                          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] w-9 text-right">
                            {row.progress_pct}%
                          </span>
                          {safeUrl && (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0" />
                          )}
                        </div>
                      </>
                    );

                    return safeUrl ? (
                      <a
                        key={res?.id || idx}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-secondary/50 px-2 -mx-2 rounded-lg transition-colors"
                      >
                        {content}
                      </a>
                    ) : (
                      <div
                        key={res?.id || idx}
                        className="group py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 -mx-2 rounded-lg"
                      >
                        {content}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Secondary Column */}
          <div className="lg:col-span-4 lg:pl-8 space-y-8">
            {/* Weekly Activity + Readiness */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">This Week</h2>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {dataLoading ? '—' : `${activeDaysCount}/7 active`}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {weekDays.map(day => (
                  <div key={day.key} className="text-center space-y-1">
                    <div className="text-[11px] text-[var(--text-muted)]">{day.label}</div>
                    <div
                      className={`h-8 rounded-lg flex items-center justify-center font-mono text-xs tabular-nums border transition-colors ${
                        day.active
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                          : day.isToday
                            ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
                            : 'bg-[var(--bg-secondary)] border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {day.dateNum}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[var(--border)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text-primary)]">Internship Readiness</span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--accent)]">
                    {dataLoading ? '—' : `${readinessBreakdown.overall}%`}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Roadmap</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.roadmapScore}%</span>
                  </div>
                  <ProgressBar value={dataLoading ? 0 : readinessBreakdown.roadmapScore} tone="success" height="xs" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>DSA (185 target)</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.dsaScore}%</span>
                  </div>
                  <ProgressBar value={dataLoading ? 0 : readinessBreakdown.dsaScore} tone="accent" height="xs" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Focus Volume</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.consistencyScore}%</span>
                  </div>
                  <ProgressBar value={dataLoading ? 0 : readinessBreakdown.consistencyScore} tone="info" height="xs" />
                </div>
              </div>
            </div>

            {/* Focus Sprint Control Strip */}
            <div className="pt-6 border-t border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Focus Sprint</h2>
                <div className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-0.5">
                  {PRESET_MINUTES.map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => selectPreset(mins)}
                      className={`px-2 py-0.5 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                        presetMins === mins
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border)] flex items-center justify-between gap-3">
                <div className="font-mono text-3xl font-semibold tabular-nums tracking-tight">
                  {formatTimer(secondsLeft)}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    loading={savingSprint}
                    onClick={toggleTimer}
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? 'Pause' : secondsLeft < presetMins * 60 && secondsLeft > 0 ? 'Resume' : 'Start'}
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={resetTimer} aria-label="Reset timer">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Chronological Activity Feed */}
            <div className="pt-6 border-t border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Activity</h2>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {dataLoading ? '—' : `${history.length} events`}
                </span>
              </div>

              {dataLoading ? (
                <div className="space-y-2">
                  {[0, 1, 2, 3].map(i => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : history.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No activity logged yet"
                  description="Resource opens and extension sync events appear here."
                />
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {history.map((h, i) => {
                    const res = unwrapResource(h.resources);
                    return (
                      <div key={i} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {res?.title || 'Tracked resource'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {h.action.replace('_', ' ')} · {h.source}
                          </div>
                        </div>
                        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] shrink-0">
                          {h.progress_pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
