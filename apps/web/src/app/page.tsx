'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import {
  ArrowRight,
  Map,
  PlayCircle,
  Terminal,
  Compass,
  FileText,
  Users,
  Sun,
  Moon,
  CheckCircle2
} from 'lucide-react';

const CAPABILITIES = [
  {
    icon: Map,
    title: 'Adaptive 12-Month Roadmaps',
    description: 'Structured month-by-month tracks with auto-skip for topics you already know and one-click community forks.'
  },
  {
    icon: PlayCircle,
    title: 'YouTube & Docs Watch Bars',
    description: 'Track exact chapter and video progress across playlists and docs, synced directly from the VYORA Chrome extension.'
  },
  {
    icon: Terminal,
    title: 'SM-2 DSA Revision Queue',
    description: 'Flag hint-assisted problems to schedule automatic spaced-repetition reviews alongside live LeetCode and GitHub sync.'
  },
  {
    icon: Compass,
    title: 'Opportunity Radar',
    description: 'Discover internships, NPTEL courses, GSoC programs, and hackathons filtered cleanly by your graduation year.'
  },
  {
    icon: Users,
    title: 'Accountability Pods',
    description: 'Form 3–5 person campus study squads with invite codes to keep streaks and weekly deep-work hours visible.'
  },
  {
    icon: FileText,
    title: 'ATS Resume & /u/handle',
    description: 'Compile verified DSA counts and featured projects into a printable 1-page resume, LaTeX export, and public profile.'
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
      {/* Top Bar */}
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-sm">
              V
            </div>
            <div className="leading-tight">
              <span className="font-semibold text-base tracking-tight text-[var(--text-primary)]">VYORA</span>
              <span className="hidden sm:inline text-xs text-[var(--text-muted)] ml-2">Progress, in motion.</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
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
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="accent">Built for CS &amp; AI/ML Engineering Tracks</Badge>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight text-[var(--text-primary)] leading-[1.08]">
              Turn scattered playlists into measurable engineering proof.
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
              VYORA brings adaptive 12-month roadmaps, resource watch bars, SM-2 DSA revision, verified opportunities, and an ATS resume builder into one calm workspace.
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
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> Chrome extension sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> LeetCode &amp; GitHub metrics
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> Shareable /u/handle portfolio
              </span>
            </div>
          </div>

          {/* Structured Product Preview Panel */}
          <div className="lg:col-span-5">
            <Card elevated className="p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)]">Command Overview</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">SDE + AI/ML Track</div>
                </div>
                <Badge variant="success">Active</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-3">
                  <div className="text-xs text-[var(--text-muted)]">Roadmap</div>
                  <div className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                    9 / 14
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div className="h-full w-[64%] rounded-full bg-[var(--accent)]" />
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-3">
                  <div className="text-xs text-[var(--text-muted)]">SM-2 Queue</div>
                  <div className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                    4 due
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-1.5">3 / 7 / 21-day cycle</div>
                </div>
              </div>

              <div className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">Striver A2Z DSA Sheet</span>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">72%</span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div className="h-full w-[72%] rounded-full bg-[var(--accent-secondary)]" />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>Synced via web + extension</span>
                  <span className="font-mono tabular-nums">13 / 18 steps</span>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="space-y-6">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Everything connected around your daily execution
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Built as one unified workspace where study progress automatically fuels your revision queue, readiness, and resume.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <Card key={title} interactive className="p-5 space-y-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[var(--accent)]" />
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{description}</p>
              </Card>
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
