'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { useProfile } from '@/components/ProfileProvider';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sun,
  Moon
} from 'lucide-react';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/dashboard';
  }
  return raw;
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function GitHubLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
      />
    </svg>
  );
}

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
  const [authError, setAuthError] = useState<string | null>(null);
  const [safeNext, setSafeNext] = useState('/dashboard');
  const firstAuthButtonRef = useRef<HTMLButtonElement | null>(null);
  const supabase = useMemo(() => createClient(), []);
  const { theme, toggleTheme } = useTheme();
  const { session, authChecked } = useProfile();

  const isAuthenticated = authChecked && Boolean(session?.user);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSafeNext(sanitizeNextPath(params.get('next')));
    if (params.get('error') === 'auth_failed') {
      setAuthError('Authentication failed or was cancelled. Please try signing in again.');
    }
  }, []);

  async function signInWith(provider: 'google' | 'github') {
    setAuthError(null);
    setLoading(provider);
    try {
      const nextParam = sanitizeNextPath(
        new URLSearchParams(window.location.search).get('next') || safeNext
      );
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextParam)}`
        }
      });
      if (error) {
        setAuthError(error.message || 'Could not initiate sign-in. Please try again.');
        setLoading(null);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not initiate sign-in. Please try again.');
      setLoading(null);
    }
  }

  function scrollToAuth() {
    const card = document.getElementById('auth-card');
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => firstAuthButtonRef.current?.focus(), 250);
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-semibold text-xs">
              V
            </div>
            <span className="font-semibold text-sm tracking-tight">VYORA</span>
            <span className="hidden sm:inline text-xs text-[var(--text-muted)]">· Progress, in motion.</span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </Button>
            {isAuthenticated ? (
              <Link href="/dashboard" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                Open Dashboard
              </Link>
            ) : (
              <Button type="button" variant="secondary" size="sm" onClick={scrollToAuth}>
                Sign in
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-20">
        {/* Editorial Split Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="accent">Built for CS &amp; AI/ML Engineering Tracks</Badge>

            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--text-primary)] leading-[1.08]">
              Turn scattered playlists into measurable engineering proof.
            </h1>

            <p className="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              VYORA brings adaptive 12-month roadmaps, resource watch bars, SM-2 DSA spaced repetition, opportunity discovery, and an ATS resume builder into one focused workspace.
            </p>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-[var(--text-muted)]">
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

          {/* Vercel/Linear-style Stacked Auth Card */}
          <div className="lg:col-span-5">
            <div
              id="auth-card"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] p-6 sm:p-7 shadow-[var(--shadow-elevated)] space-y-5 max-w-md w-full lg:ml-auto"
            >
              <div className="space-y-2">
                <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-semibold text-sm">
                  V
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Sign in to VYORA
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Continue to your roadmaps, DSA queue, and portfolio.
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-[var(--error-soft)] border border-error/30 px-3 py-2.5 text-xs text-[var(--error)]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              {isAuthenticated ? (
                <Link
                  href="/dashboard"
                  className={buttonVariants({ variant: 'primary', size: 'lg', className: 'w-full h-11 rounded-lg' })}
                >
                  Open Dashboard
                </Link>
              ) : (
                <div className="flex flex-col gap-2.5 w-full">
                  <button
                    ref={firstAuthButtonRef}
                    type="button"
                    disabled={loading !== null}
                    onClick={() => signInWith('google')}
                    className="vyora-press h-11 w-full rounded-lg inline-flex items-center justify-center gap-2.5 bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] hover:bg-elevated/80 border border-[var(--border)] text-[var(--text-primary)] font-medium text-sm transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    {loading === 'google' ? (
                      <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                    ) : (
                      <GoogleLogo />
                    )}
                    <span>{loading === 'google' ? 'Redirecting...' : 'Continue with Google'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={loading !== null}
                    onClick={() => signInWith('github')}
                    className="vyora-press h-11 w-full rounded-lg inline-flex items-center justify-center gap-2.5 bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] hover:bg-elevated/80 border border-[var(--border)] text-[var(--text-primary)] font-medium text-sm transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    {loading === 'github' ? (
                      <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                    ) : (
                      <GitHubLogo />
                    )}
                    <span>{loading === 'github' ? 'Redirecting...' : 'Continue with GitHub'}</span>
                  </button>
                </div>
              )}

              <p className="border-t border-[var(--border)] pt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
                Use the same provider each time you sign in so your roadmaps, study streak, and Chrome extension key stay under one account.
              </p>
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
