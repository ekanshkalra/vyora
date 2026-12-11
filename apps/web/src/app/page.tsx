'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  ArrowRight,
  CheckCircle2,
  Sun,
  Moon
} from 'lucide-react';

const CAPABILITY_INDEX = [
  {
    index: '01',
    title: 'Adaptive 12-Month Roadmaps',
    detail: 'Structured monthly milestones with auto-skip for pre-known skills and one-click community forks.'
  },
  {
    index: '02',
    title: 'YouTube & Docs Watch Sync',
    detail: 'Track video watch depth and documentation chapters automatically via the Manifest V3 Chrome extension.'
  },
  {
    index: '03',
    title: 'SM-2 DSA Revision Queue',
    detail: 'Hint-assisted coding problems schedule automatically on 3, 7, and 21-day intervals alongside LeetCode & GitHub sync.'
  },
  {
    index: '04',
    title: 'India Opportunity Radar & Pods',
    detail: 'Filter verified internships, NPTEL courses, and GSoC tracks by graduation year and team up in campus squads.'
  },
  {
    index: '05',
    title: 'ATS Resume & /u/handle Proof',
    detail: 'Compile verified DSA counts and featured projects into a printable 1-page resume, LaTeX source, and public portfolio.'
  }
];

export default function LandingPage() {
  const [loading, setLoading] = useState<'google' | 'github' | null>(null);
  const supabase = useMemo(() => createClient(), []);
  const { theme, toggleTheme } = useTheme();

  async function signInWith(provider: 'google' | 'github') {
    setLoading(provider);
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` }
    });
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-xs">
              V
            </div>
            <span className="font-semibold text-sm tracking-tight">VYORA</span>
            <span className="hidden sm:inline text-xs text-[var(--text-muted)]">· Progress, in motion.</span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={loading === 'google'}
              disabled={loading !== null}
              onClick={() => signInWith('google')}
            >
              Sign in
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-20">
        {/* Editorial Split Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="accent">Built for CS &amp; AI/ML Engineering Tracks</Badge>

            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--text-primary)] leading-[1.08]">
              Turn scattered playlists into measurable engineering proof.
            </h1>

            <p className="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              VYORA brings adaptive 12-month roadmaps, resource watch bars, SM-2 DSA spaced repetition, opportunity discovery, and an ATS resume builder into one focused workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                size="lg"
                loading={loading === 'google'}
                disabled={loading !== null}
                onClick={() => signInWith('google')}
              >
                {loading === 'google' ? 'Redirecting...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                loading={loading === 'github'}
                disabled={loading !== null}
                onClick={() => signInWith('github')}
              >
                {loading === 'github' ? 'Redirecting...' : 'Continue with GitHub'}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> Manifest V3 Chrome sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> LeetCode &amp; GitHub metrics
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> Public /u/handle portfolio
              </span>
            </div>
          </div>

          {/* Single Precision Workspace Frame (Hairline-structured, not generic card grid) */}
          <div className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">SDE + AI/ML 12-Month Track</span>
              <span className="font-mono tabular-nums text-[var(--text-muted)]">Month 4 of 12</span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--border)] border-b border-[var(--border)] bg-[var(--bg-canvas)]">
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">Milestones</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  9/14
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">SM-2 Due</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[var(--warning)] mt-0.5">
                  4
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">Streak</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[var(--success)] mt-0.5">
                  18d
                </div>
              </div>
            </div>

            <div className="divide-y divide-[var(--border)]">
              <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">
                    Arrays, Hashing &amp; Two Pointers
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">SDE Foundation · 22.0h</div>
                </div>
                <Badge variant="accent">In progress</Badge>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">Striver A2Z DSA Sheet</div>
                  <div className="mt-1.5 h-1 w-32 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div className="h-full w-[72%] bg-[var(--accent-secondary)]" />
                  </div>
                </div>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">72%</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">LRU Cache · Graphs</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Due for SM-2 review</div>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">Interval 7d</span>
              </div>
            </div>
          </div>
        </section>

        {/* Editorial Capability Index (Structured List, NOT card boxes) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-10 border-t border-[var(--border)]">
          <div className="lg:col-span-4 space-y-2">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              One connected system
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Every milestone, playlist, coding review, and engineering project updates the same unified record.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[var(--border)] border-t lg:border-t-0 border-[var(--border)]">
            {CAPABILITY_INDEX.map(item => (
              <div key={item.index} className="py-4 first:pt-4 lg:first:pt-0 flex items-baseline gap-4 sm:gap-6">
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                  {item.index}
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <span>VYORA — Progress, in motion.</span>
          <span>Adaptive roadmaps, resource sync, SM-2 DSA, and proof-of-work portfolios.</span>
        </div>
      </footer>
    </div>
  );
}
