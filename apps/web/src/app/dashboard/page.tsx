'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type { Profile } from '@/types/database';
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

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [completedNodes, setCompletedNodes] = useState(0);
  const [totalNodes, setTotalNodes] = useState(14);
  const [dsaCount, setDsaCount] = useState(0);
  const [resProg, setResProg] = useState<ResourceProgressRow[]>([]);
  const [history, setHistory] = useState<ResourceHistoryRow[]>([]);
  const [sessions, setSessions] = useState<StudySessionRow[]>([]);

  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [copiedKey, setCopiedKey] = useState(false);

  // Focus Sprint Timer
  const [presetMins, setPresetMins] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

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
      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setHours(0, 0, 0, 0);
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);

      const [
        { data: prof },
        { count: roadmapCompletedCount },
        { count: officialNodesCount },
        { data: resourceProgress },
        { data: resourceHistory },
        { count: dsaSolvedCount },
        { data: studySessions }
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        supabase
          .from('user_roadmap_progress')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .in('status', ['completed', 'skipped']),
        supabase.from('roadmap_nodes').select('id', { count: 'exact', head: true }),
        supabase
          .from('user_resource_progress')
          .select('progress_pct, visits_count, resume_note, last_opened_at, resources(id, title, url, resource_type)')
          .eq('user_id', userId)
          .order('last_opened_at', { ascending: false })
          .limit(8),
        supabase
          .from('resource_history')
          .select('action, progress_pct, source, created_at, resources(title, url)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(8),
        supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase
          .from('study_sessions')
          .select('duration_minutes, logged_at')
          .eq('user_id', userId)
          .gte('logged_at', fourteenDaysAgo.toISOString())
      ]);

      if (!active) return;

      const typedProfile = (prof as Profile | null) ?? null;
      if (typedProfile && !typedProfile.onboarding_completed) {
        router.replace('/onboarding');
        return;
      }

      setProfile(typedProfile);
      setCompletedNodes(roadmapCompletedCount || 0);
      if (officialNodesCount && officialNodesCount > 0) {
        setTotalNodes(Math.max(14, Math.min(officialNodesCount, 14)));
      }
      setResProg((resourceProgress || []) as ResourceProgressRow[]);
      setHistory((resourceHistory || []) as ResourceHistoryRow[]);
      setDsaCount(dsaSolvedCount || 0);
      setSessions((studySessions || []) as StudySessionRow[]);
      setLoading(false);
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (secondsLeft !== 0 || timerRunning || !profile) return;
    let active = true;

    async function persistSprint() {
      if (!profile) return;
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from('study_sessions').insert({
        user_id: profile.id,
        track_label: 'Focus Sprint',
        duration_minutes: presetMins,
        logged_at: nowIso
      });
      if (!active || error) return;

      const nextTotal = (profile.total_study_minutes || 0) + presetMins;
      await supabase.from('profiles').update({ total_study_minutes: nextTotal }).eq('id', profile.id);
      if (!active) return;

      setProfile(prev => (prev ? { ...prev, total_study_minutes: nextTotal } : prev));
      setSessions(prev => [...prev, { duration_minutes: presetMins, logged_at: nowIso }]);
      toast({
        title: `${presetMins}m focus session logged`,
        description: 'Added to your Study Cadence and total focus hours.',
        tone: 'success'
      });
    }

    persistSprint();
    return () => {
      active = false;
    };
  }, [presetMins, profile, secondsLeft, supabase, timerRunning, toast]);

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
    setTimerRunning(false);
    setPresetMins(mins);
    setSecondsLeft(mins * 60);
  }

  function resetTimer() {
    setTimerRunning(false);
    setSecondsLeft(presetMins * 60);
  }

  const totalStudyHrs = ((profile?.total_study_minutes || 0) / 60).toFixed(1);
  const milestonePct = Math.min(100, Math.round((completedNodes / totalNodes) * 100));
  const dsaPct = Math.min(100, Math.round((dsaCount / 185) * 100));

  const { cadenceData, cadenceTotalHrs, minutesByDate } = useMemo(() => {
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
    const roadmapScore = Math.min(100, Math.round((completedNodes / totalNodes) * 100));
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

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar handle={profile?.handle} streakDays={profile?.streak_days} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow={
            loading
              ? undefined
              : `${profile?.college || 'VYORA Workspace'} · Year ${profile?.current_year || 1} · ${profile?.branch || 'Engineering'}`
          }
          title={loading ? 'Loading overview...' : `Welcome back, ${profile?.full_name || profile?.handle}`}
          description="Monitor your 12-month roadmap completion, DSA revision pace, resource progress, and weekly study rhythm."
          actions={
            !loading && (
              <>
                {profile?.handle && (
                  <Link href={`/u/${profile.handle}`}>
                    <Button type="button" variant="secondary">
                      Public Profile
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                )}
                <Link href="/roadmaps">
                  <Button type="button">
                    Continue Roadmap
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </>
            )
          }
        />

        {/* Primary KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link href="/roadmaps" className="block">
            <Card interactive className="p-5 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Roadmap Milestones</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {completedNodes}
                    <span className="text-sm font-normal text-[var(--text-muted)]"> / {totalNodes}</span>
                  </span>
                  <Badge variant="success">{milestonePct}%</Badge>
                </div>
              )}
              <ProgressBar value={loading ? 0 : milestonePct} tone="success" height="xs" />
            </Card>
          </Link>

          <Link href="/dsa" className="block">
            <Card interactive className="p-5 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">DSA Problems Solved</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {dsaCount}
                    <span className="text-sm font-normal text-[var(--text-muted)]"> / 185</span>
                  </span>
                  <Badge variant="accent">{dsaPct}%</Badge>
                </div>
              )}
              <ProgressBar value={loading ? 0 : dsaPct} tone="accent" height="xs" />
            </Card>
          </Link>

          <Card className="p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Focus Time Logged</span>
              <Badge variant="warning">
                <Flame className="w-3 h-3" /> {profile?.streak_days || 0}d streak
              </Badge>
            </div>
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {totalStudyHrs}h
              </div>
            )}
            <div className="text-xs text-[var(--text-muted)]">
              Daily goal: <span className="font-mono tabular-nums">{profile?.daily_minutes || 150}m</span>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Extension Sync</span>
              <Badge variant="success">Ready</Badge>
            </div>
            {loading ? (
              <Skeleton className="h-6 w-full" />
            ) : (
              <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)] truncate">
                {maskApiKey(profile?.extension_api_key)}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={copyExtensionKey}
                disabled={loading || !profile?.extension_api_key}
              >
                {copiedKey ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey ? 'Copied' : 'Copy key'}
              </Button>
              <Link href="/settings" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                Manage
              </Link>
            </div>
          </Card>
        </section>

        {/* Analytics Row: Study Cadence (7 cols) + Weekly Activity & Readiness (5 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 p-5 flex flex-col justify-between gap-4">
            <CardHeader>
              <div>
                <CardTitle>Study Cadence</CardTitle>
                <CardDescription>Daily focus hours logged over the last 14 days</CardDescription>
              </div>
              <div className="text-right">
                <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {loading ? '—' : `${cadenceTotalHrs}h`}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">14-day total</div>
              </div>
            </CardHeader>

            {loading ? (
              <Skeleton className="h-52 w-full" />
            ) : Number(cadenceTotalHrs) === 0 ? (
              <EmptyState
                icon={Timer}
                title="No focus sessions in the last 14 days"
                description="Run a Focus Sprint below to start building your daily study cadence chart."
              />
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cadenceData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="axisLabel"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      tickFormatter={(v: number) => `${v}h`}
                    />
                    <RechartsTooltip content={<CadenceTooltip />} cursor={{ fill: 'var(--bg-elevated)' }} />
                    <Bar dataKey="hours" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-5">
            <div>
              <CardHeader>
                <div>
                  <CardTitle>Weekly Activity</CardTitle>
                  <CardDescription>Mon–Sun consistency check-ins</CardDescription>
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  {loading ? '—' : `${activeDaysCount}/7 active`}
                </span>
              </CardHeader>

              <div className="grid grid-cols-7 gap-1.5 mt-4">
                {weekDays.map(day => (
                  <div key={day.key} className="text-center space-y-1.5">
                    <div className="text-[11px] text-[var(--text-muted)]">{day.label}</div>
                    <div
                      className={`h-8 rounded-lg flex items-center justify-center font-mono text-xs tabular-nums border transition-colors ${
                        day.active
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                          : day.isToday
                            ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
                            : 'bg-[var(--bg-canvas)] border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {day.dateNum}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Internship Readiness</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent)]">
                  {loading ? '—' : `${readinessBreakdown.overall}%`}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Roadmap Execution</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.roadmapScore}%</span>
                  </div>
                  <ProgressBar value={loading ? 0 : readinessBreakdown.roadmapScore} tone="success" height="xs" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>DSA Target (185)</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.dsaScore}%</span>
                  </div>
                  <ProgressBar value={loading ? 0 : readinessBreakdown.dsaScore} tone="accent" height="xs" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Focus Volume (30h baseline)</span>
                    <span className="font-mono tabular-nums">{readinessBreakdown.consistencyScore}%</span>
                  </div>
                  <ProgressBar value={loading ? 0 : readinessBreakdown.consistencyScore} tone="info" height="xs" />
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* Workspace Row: Active Tracks (7 cols) + Focus Timer & Recent Activity (5 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Active Learning Tracks</CardTitle>
                <CardDescription>Resume playlists, docs, and courses from your library</CardDescription>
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

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[0, 1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-28 w-full" />
                ))}
              </div>
            ) : filteredTracks.length === 0 ? (
              <EmptyState
                icon={BookmarkPlus}
                title="No tracks in this view"
                description={
                  resProg.length === 0
                    ? 'Open a resource in Library to see live progress tracking here.'
                    : 'Switch filter tabs or continue learning in your Library.'
                }
                action={
                  <Link href="/library">
                    <Button type="button" variant="secondary" size="sm">
                      Open Library <ArrowUpRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredTracks.map((row, idx) => {
                  const res = unwrapResource(row.resources);
                  return (
                    <a
                      key={res?.id || idx}
                      href={res?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vyora-card-elevated vyora-card-interactive p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="neutral">{res?.resource_type || 'track'}</Badge>
                          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                            {row.progress_pct}%
                          </span>
                        </div>
                        <div className="text-sm font-medium text-[var(--text-primary)] line-clamp-1">
                          {res?.title}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] truncate">
                          {row.resume_note || `${row.visits_count} opens logged`}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <ProgressBar
                          value={row.progress_pct}
                          tone={row.progress_pct >= 100 ? 'success' : 'accent'}
                          height="xs"
                        />
                        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                          <span>Resume resource</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="lg:col-span-5 space-y-4">
            {/* Focus Sprint Timer */}
            <Card elevated className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Focus Sprint</CardTitle>
                  <CardDescription>Auto-logs completed blocks to study cadence</CardDescription>
                </div>
                <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] p-0.5">
                  {PRESET_MINUTES.map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => selectPreset(mins)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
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

              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="font-mono text-4xl font-semibold tabular-nums tracking-tight text-[var(--text-primary)]">
                  {formatTimer(secondsLeft)}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      if (secondsLeft === 0) setSecondsLeft(presetMins * 60);
                      setTimerRunning(r => !r);
                    }}
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? 'Pause' : secondsLeft < presetMins * 60 && secondsLeft > 0 ? 'Resume' : 'Start'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={resetTimer} aria-label="Reset timer">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>

            {/* Recent Activity */}
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <CardTitle>Recent Activity</CardTitle>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {loading ? '—' : `${history.length} events`}
                </span>
              </div>

              {loading ? (
                <div className="space-y-2">
                  {[0, 1, 2, 3].map(i => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : history.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No activity logged yet"
                  description="Open resources from Library or sync via the extension to view recent updates."
                />
              ) : (
                <div className="divide-y divide-[var(--border)] max-h-64 overflow-y-auto">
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
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
