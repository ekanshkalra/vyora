'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { Profile } from '@/types/database';
import { ArrowUpRight, Check, Copy, Pause, Play, RotateCcw } from 'lucide-react';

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

const POMODORO_SECONDS = 25 * 60;
const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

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
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  const [sessions, setSessions] = useState<StudySessionRow[]>([]);

  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Focus Sprint 25:00 countdown timer
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [sprintNote, setSprintNote] = useState('');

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

  // Countdown tick & completion logging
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
        duration_minutes: 25,
        logged_at: nowIso
      });
      if (!active || error) return;

      const nextTotal = (profile.total_study_minutes || 0) + 25;
      await supabase.from('profiles').update({ total_study_minutes: nextTotal }).eq('id', profile.id);
      if (!active) return;

      setProfile(prev => (prev ? { ...prev, total_study_minutes: nextTotal } : prev));
      setSessions(prev => [...prev, { duration_minutes: 25, logged_at: nowIso }]);
      setSprintNote('Logged 25m sprint.');
    }

    persistSprint();
    return () => {
      active = false;
    };
  }, [secondsLeft, timerRunning, profile, supabase]);

  async function copyExtensionKey() {
    if (!profile?.extension_api_key) return;
    try {
      await navigator.clipboard.writeText(profile.extension_api_key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Ignore clipboard failure in unsupported context
    }
  }

  function resetTimer() {
    setTimerRunning(false);
    setSecondsLeft(POMODORO_SECONDS);
    setSprintNote('');
  }

  const totalStudyHrs = ((profile?.total_study_minutes || 0) / 60).toFixed(1);

  // Build 14-day Study Cadence bars
  const { cadenceDays, maxHours, cadenceTotalHrs, minutesByDate } = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of sessions) {
      const key = toLocalDateKey(new Date(s.logged_at));
      map[key] = (map[key] || 0) + (s.duration_minutes || 0);
    }
    if (profile?.last_active_date && !map[profile.last_active_date]) {
      // Preserve last_active_date visibility in weekly indicator if no session row exists
      map[profile.last_active_date] = 0;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list: { key: string; shortDate: string; hours: number; isToday: boolean }[] = [];
    let totalMins = 0;
    let peakHours = 0;

    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toLocalDateKey(d);
      const mins = map[key] || 0;
      const hrs = mins / 60;
      totalMins += mins;
      if (hrs > peakHours) peakHours = hrs;
      list.push({
        key,
        shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        hours: hrs,
        isToday: offset === 0
      });
    }

    return {
      cadenceDays: list,
      maxHours: Math.max(2, Math.ceil(peakHours * 2) / 2),
      cadenceTotalHrs: (totalMins / 60).toFixed(1),
      minutesByDate: map
    };
  }, [sessions, profile?.last_active_date]);

  // Build current Monday–Sunday strip
  const { weekDays, activeDaysCount } = useMemo(() => {
    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const todayKey = toLocalDateKey(now);
    const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);

    const days = labels.map((letter, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = toLocalDateKey(d);
      const hasSession = (minutesByDate[key] || 0) > 0 || profile?.last_active_date === key;
      return {
        letter,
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

  // Internship Readiness Index (weighted from roadmap, DSA, and study hours)
  const readinessPct = useMemo(() => {
    const roadmapPts = Math.min(40, (completedNodes / 14) * 40);
    const dsaPts = Math.min(40, (dsaCount / 185) * 40);
    const hoursPts = Math.min(20, (Number(totalStudyHrs) / 30) * 20);
    return Math.min(100, Math.round(roadmapPts + dsaPts + hoursPts));
  }, [completedNodes, dsaCount, totalStudyHrs]);

  const readinessLabel =
    readinessPct >= 75 ? 'Interview-Ready' : readinessPct >= 40 ? 'Building Momentum' : 'Foundation Stage';
  const ringOffset = RING_CIRCUMFERENCE * (1 - readinessPct / 100);

  const filteredTracks = useMemo(() => {
    if (trackFilter === 'in_progress') {
      return resProg.filter(r => r.progress_pct > 0 && r.progress_pct < 100);
    }
    if (trackFilter === 'completed') {
      return resProg.filter(r => r.progress_pct >= 100);
    }
    return resProg;
  }, [resProg, trackFilter]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-1)]">
      <Navbar handle={profile?.handle} streakDays={profile?.streak_days} />

      <main className="max-w-[1360px] mx-auto px-4 sm:px-8 py-7 space-y-6">
        {/* Minimal Swiss Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 enter">
          <div>
            {loading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-3 w-44 rounded bg-[var(--bg-surface-2)]" />
                <div className="h-8 w-64 rounded-lg bg-[var(--bg-surface-2)]" />
              </div>
            ) : (
              <>
                <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--text-3)]">
                  {profile?.college || 'VYORA'} · YEAR {profile?.current_year || 1} · {profile?.branch || 'CS'}
                </div>
                <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[var(--text-1)] mt-1">
                  Welcome back, {profile?.full_name || profile?.handle}
                </h1>
              </>
            )}
          </div>

          {profile?.handle && (
            <Link
              href={`/u/${profile.handle}`}
              className="group press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-1)] self-start transition-colors"
            >
              <span className="font-mono text-[var(--text-2)]">/u/{profile.handle}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-2)] arrow-shift" />
            </Link>
          )}
        </div>

        {/* Upper 12-Col Bento Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: 4 cols, 2x2 KPI Grid */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            {/* 1) Focal Alabaster Card: Roadmap Milestones */}
            <Link
              href="/roadmaps"
              className="card-focal group p-4 flex flex-col justify-between min-h-[136px] enter enter-1"
            >
              <div className="relative z-[1] flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--focal-muted)]">Milestones</span>
                <ArrowUpRight className="w-4 h-4 arrow-shift shrink-0" />
              </div>
              <div className="relative z-[1]">
                {loading ? (
                  <div className="h-8 w-14 rounded bg-[var(--focal-muted)]/20 animate-pulse mt-1" />
                ) : (
                  <div className="font-display font-mono-tabular text-3xl font-bold tracking-tight">
                    {completedNodes}
                  </div>
                )}
                <div className="text-[11px] text-[var(--focal-muted)] mt-1">Completed &amp; skipped</div>
              </div>
            </Link>

            {/* 2) Flat Card: DSA Solved */}
            <Link
              href="/dsa"
              className="card group p-4 flex flex-col justify-between min-h-[136px] enter enter-2"
            >
              <div className="relative z-[1] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-2)]">DSA Solved</span>
                <ArrowUpRight className="w-4 h-4 text-[var(--text-3)] arrow-shift shrink-0" />
              </div>
              <div className="relative z-[1]">
                {loading ? (
                  <div className="h-8 w-14 rounded bg-[var(--bg-surface-2)] animate-pulse mt-1" />
                ) : (
                  <div className="font-display font-mono-tabular text-3xl font-bold text-[var(--text-1)] tracking-tight">
                    {dsaCount}
                  </div>
                )}
                <div className="text-[11px] text-[var(--text-3)] mt-1">SM-2 &amp; synced</div>
              </div>
            </Link>

            {/* 3) Flat Card: Focus Logged + single 6px Vermilion streak dot */}
            <div className="card p-4 flex flex-col justify-between min-h-[136px] enter enter-3">
              <div className="relative z-[1] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-2)]">Focus Logged</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[var(--text-2)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />
                  {profile?.streak_days || 0}d
                </span>
              </div>
              <div className="relative z-[1]">
                {loading ? (
                  <div className="h-8 w-16 rounded bg-[var(--bg-surface-2)] animate-pulse mt-1" />
                ) : (
                  <div className="font-display font-mono-tabular text-3xl font-bold text-[var(--text-1)] tracking-tight">
                    {totalStudyHrs}h
                  </div>
                )}
                <div className="text-[11px] text-[var(--text-3)] mt-1">Total deep work</div>
              </div>
            </div>

            {/* 4) Flat Card: Chrome Extension Sync */}
            <div className="card p-4 flex flex-col justify-between min-h-[136px] enter enter-4">
              <div className="relative z-[1] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-2)]">Extension Sync</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-2)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Ready
                </span>
              </div>
              <div className="relative z-[1] space-y-2">
                {loading ? (
                  <div className="h-4 w-full rounded bg-[var(--bg-surface-2)] animate-pulse" />
                ) : (
                  <div className="font-mono-tabular text-xs text-[var(--text-2)] truncate">
                    {maskApiKey(profile?.extension_api_key)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={copyExtensionKey}
                  disabled={loading || !profile?.extension_api_key}
                  className="press inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] text-[11px] font-mono text-[var(--text-1)] transition-colors disabled:opacity-50"
                >
                  {copiedKey ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-[var(--text-3)]" /> Copy Key
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Center: 5 cols, 14-Day Study Cadence */}
          <div className="lg:col-span-5 card p-5 flex flex-col justify-between min-h-[284px] enter enter-3">
            <div className="relative z-[1] flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">Study Cadence</h2>
                <p className="text-xs text-[var(--text-3)] mt-0.5">14-day focus log</p>
              </div>
              <span className="font-mono-tabular text-xs text-[var(--text-2)]">
                {loading ? '—' : `${cadenceTotalHrs}h`}
              </span>
            </div>

            {loading ? (
              <div className="relative z-[1] h-40 rounded-lg bg-[var(--bg-surface-2)] animate-pulse mt-4" />
            ) : (
              <div className="relative z-[1] mt-6 flex-1 flex flex-col justify-end">
                <div className="relative h-36 flex items-end justify-between gap-1.5 pl-7 pr-1">
                  {/* Subtle dashed horizontal hairlines */}
                  <div className="pointer-events-none absolute inset-0 left-7 flex flex-col justify-between">
                    {[maxHours, maxHours / 2, 0].map((tick, idx) => (
                      <div key={idx} className="relative w-full border-t border-dashed border-[var(--border)]">
                        <span className="absolute -left-7 -top-2 font-mono-tabular text-[10px] text-[var(--text-3)]">
                          {tick % 1 === 0 ? `${tick}h` : `${tick.toFixed(1)}h`}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* 14 slim vertical rounded bars */}
                  {cadenceDays.map((day, idx) => {
                    const heightPct = day.hours > 0 ? Math.max(10, Math.round((day.hours / maxHours) * 100)) : 0;
                    const isHovered = hoveredDayIdx === idx;
                    return (
                      <div
                        key={day.key}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                        onFocus={() => setHoveredDayIdx(idx)}
                        onBlur={() => setHoveredDayIdx(null)}
                        tabIndex={0}
                        aria-label={`${day.shortDate}: ${day.hours.toFixed(1)} hours`}
                        className="relative flex-1 h-full flex items-end justify-center cursor-pointer focus:outline-none"
                      >
                        {isHovered && (
                          <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 z-20 px-2 py-1 rounded-md bg-[var(--focal-bg)] text-[var(--focal-ink)] border border-[var(--border)] font-mono-tabular text-[10px] font-medium whitespace-nowrap">
                            {day.shortDate} · {day.hours.toFixed(1)}h
                          </div>
                        )}
                        <div
                          className={`w-2 sm:w-2.5 rounded-t-full transition-all duration-200 ${
                            day.hours > 0
                              ? day.isToday
                                ? 'bg-[var(--signal)]'
                                : isHovered
                                  ? 'bg-[var(--text-1)]'
                                  : 'bg-[var(--text-2)]'
                              : isHovered
                                ? 'bg-[var(--text-3)] h-1.5'
                                : 'bg-[var(--border-strong)] h-1'
                          }`}
                          style={day.hours > 0 ? { height: `${heightPct}%` } : undefined}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pl-7 pr-1 pt-2 text-[10px] font-mono text-[var(--text-3)]">
                  <span>{cadenceDays[0]?.shortDate}</span>
                  <span>{cadenceDays[6]?.shortDate}</span>
                  <span>Today</span>
                </div>
              </div>
            )}
          </div>

          {/* Right: 3 cols, This Week + Internship Index */}
          <div className="lg:col-span-3 card p-5 flex flex-col justify-between min-h-[284px] enter enter-4">
            <div className="relative z-[1]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">This Week</h2>
                <span className="font-mono-tabular text-[11px] text-[var(--text-3)]">
                  {loading ? '—' : `${activeDaysCount}/7d`}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 mt-3 text-center">
                {weekDays.map(day => (
                  <div key={day.key} className="space-y-1.5">
                    <div className="text-[10px] font-mono text-[var(--text-3)]">{day.letter}</div>
                    <div
                      className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center font-mono-tabular text-[11px] transition-colors ${
                        day.active
                          ? 'bg-[var(--focal-bg)] text-[var(--focal-ink)] font-semibold'
                          : day.isToday
                            ? 'border border-[var(--signal)] text-[var(--text-1)] font-semibold'
                            : 'border border-[var(--border)] text-[var(--text-3)]'
                      }`}
                    >
                      {day.dateNum}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-[1] border-t border-[var(--border)] pt-4 mt-4 flex items-center gap-3.5">
              <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth={5}
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--signal)"
                    strokeWidth={5}
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={loading ? RING_CIRCUMFERENCE : ringOffset}
                    style={{ transition: 'stroke-dashoffset 420ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
                  />
                </svg>
                <span className="absolute font-mono-tabular text-xs font-bold text-[var(--text-1)]">
                  {loading ? '—' : `${readinessPct}%`}
                </span>
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-1)]">Internship Index</div>
                <div className="text-[11px] text-[var(--text-2)] mt-0.5">{readinessLabel}</div>
                <div className="text-[10px] font-mono-tabular text-[var(--text-3)] mt-1 truncate">
                  {completedNodes}/14 nodes · {dsaCount}/185 DSA
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Lower 12-Col Asymmetric Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: 8 cols, Active Tracks */}
          <div className="lg:col-span-8 card p-5 space-y-4 enter enter-5">
            <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">Active Tracks</h2>
                <Link
                  href="/library"
                  className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors"
                >
                  Library
                  <ArrowUpRight className="w-3.5 h-3.5 arrow-shift" />
                </Link>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-[10px] bg-[var(--bg-surface-2)] border border-[var(--border)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'in_progress', label: 'In Progress' },
                    { id: 'completed', label: 'Completed' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrackFilter(tab.id)}
                    className={`press px-2.5 py-1 rounded-[8px] text-[11px] font-medium transition-colors border ${
                      trackFilter === tab.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-1)] border-[var(--border-strong)]'
                        : 'text-[var(--text-2)] hover:text-[var(--text-1)] border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative z-[1] grid grid-cols-1 sm:grid-cols-2 gap-3">
              {loading ? (
                [0, 1, 2, 3].map(i => (
                  <div
                    key={i}
                    className="h-28 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface-2)] animate-pulse"
                  />
                ))
              ) : filteredTracks.length === 0 ? (
                <div className="col-span-full py-10 text-center border border-dashed border-[var(--border)] rounded-[12px]">
                  <p className="text-xs text-[var(--text-2)]">
                    {resProg.length === 0
                      ? 'Open a resource in Library to track your progress here.'
                      : 'No tracks match this filter yet.'}
                  </p>
                </div>
              ) : (
                filteredTracks.map((row, idx) => {
                  const res = unwrapResource(row.resources);
                  return (
                    <a
                      key={res?.id || idx}
                      href={res?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] p-4 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-3)]">
                        <span className="uppercase tracking-wider">{res?.resource_type || 'track'}</span>
                        <span className="font-mono-tabular">
                          {row.visits_count} clicks · {row.progress_pct}%
                        </span>
                      </div>

                      <div className="text-sm font-semibold text-[var(--text-1)] mt-1.5 line-clamp-1">
                        {res?.title}
                      </div>
                      <div className="text-xs text-[var(--text-2)] mt-0.5 truncate">
                        {row.resume_note || 'Resume where you left off'}
                      </div>

                      {/* Thin 3px 5-segment progress bar (no glow) */}
                      <div className="grid grid-cols-5 gap-1 mt-3" aria-label={`Progress ${row.progress_pct}%`}>
                        {[0, 1, 2, 3, 4].map(seg => {
                          const segStart = seg * 20;
                          const segFill = Math.max(0, Math.min(100, ((row.progress_pct - segStart) / 20) * 100));
                          return (
                            <div key={seg} className="h-[3px] rounded-full bg-[var(--border)] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  row.progress_pct >= 100 ? 'bg-[var(--text-1)]' : 'bg-[var(--signal)]'
                                }`}
                                style={{ width: `${segFill}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-[var(--text-2)]">
                        <span>Resume</span>
                        <ArrowUpRight className="w-3.5 h-3.5 arrow-shift" />
                      </div>
                    </a>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: 4 cols, Focus Sprint Card + Recent Activity Ledger */}
          <div className="lg:col-span-4 space-y-4">
            {/* High-Contrast Alabaster Focus Sprint Card */}
            <div className="card-focal p-5 enter enter-5">
              <div className="relative z-[1] flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--focal-muted)]">Focus Sprint</span>
                <span className="font-mono-tabular text-[11px] text-[var(--focal-muted)]">25:00 Pomodoro</span>
              </div>

              <div className="relative z-[1] font-mono-tabular text-4xl font-bold tracking-tight mt-2">
                {formatTimer(secondsLeft)}
              </div>

              {sprintNote && (
                <div className="relative z-[1] text-[11px] font-mono text-[var(--focal-muted)] mt-1">
                  {sprintNote}
                </div>
              )}

              <div className="relative z-[1] flex items-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setSprintNote('');
                    if (secondsLeft === 0) setSecondsLeft(POMODORO_SECONDS);
                    setTimerRunning(r => !r);
                  }}
                  className="press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[var(--focal-ink)] text-[var(--focal-bg)] text-xs font-semibold transition-opacity hover:opacity-90"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> {secondsLeft < POMODORO_SECONDS && secondsLeft > 0 ? 'Resume' : 'Start'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={resetTimer}
                  className="press inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[var(--focal-muted)]/35 text-[var(--focal-ink)] text-xs font-medium hover:border-[var(--focal-ink)] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </div>

            {/* Hairline-Divided Recent Activity Ledger */}
            <div className="card p-5 enter enter-6">
              <div className="relative z-[1] flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">Recent Activity</h2>
                <span className="font-mono-tabular text-[11px] text-[var(--text-3)]">
                  {loading ? '—' : `${history.length} events`}
                </span>
              </div>

              <div className="relative z-[1] mt-3 max-h-64 overflow-y-auto divide-y divide-[var(--border)]">
                {loading ? (
                  [0, 1, 2, 3].map(i => (
                    <div key={i} className="py-2.5">
                      <div className="h-9 rounded bg-[var(--bg-surface-2)] animate-pulse" />
                    </div>
                  ))
                ) : history.length === 0 ? (
                  <p className="text-xs text-[var(--text-3)] py-6 text-center">No activity logged yet.</p>
                ) : (
                  history.map((h, i) => {
                    const res = unwrapResource(h.resources);
                    return (
                      <div key={i} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-1)] truncate">
                            {res?.title || 'Tracked resource'}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--text-3)] mt-0.5">
                            {h.action} · {h.source}
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs text-[var(--text-2)] shrink-0">
                          {h.progress_pct}%
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
