'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ArrowRight, Sparkles, PlayCircle, Code2, Globe, ShieldCheck } from 'lucide-react';

export default function LandingPage() {
  const [loading, setLoading] = useState<'google' | 'github' | null>(null);
  const supabase = createClient();

  async function signInWith(provider: 'google' | 'github') {
    setLoading(provider);
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` }
    });
  }

  return (
    <main className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-10 max-w-6xl mx-auto">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center font-black text-slate-950">
            V
          </div>
          <div>
            <span className="font-extrabold text-xl text-white tracking-tight">VYORA</span>
            <p className="text-[11px] text-emerald-400 font-medium -mt-1">Progress, in motion.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => signInWith('google')}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
        >
          Sign In
        </button>
      </header>

      <section className="my-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Sparkles className="w-3.5 h-3.5" /> Built for Indian CS &amp; AI/ML Undergrads
          </span>
          <h1 className="text-4xl sm:text-6xl font-extrabold text-white leading-[1.08] tracking-tight">
            Turn scattered playlists into <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">internship-ready proof.</span>
          </h1>
          <p className="text-slate-400 text-base sm:text-lg max-w-xl">
            VYORA combines adaptive 12-month roadmaps, YouTube-style link watch bars synced by a Chrome extension, SM-2 DSA spaced repetition, and India eligibility-filtered opportunities.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => signInWith('google')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/40 transition disabled:opacity-60"
            >
              {loading === 'google' ? 'Redirecting...' : 'Continue with Google'} <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => signInWith('github')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition disabled:opacity-60"
            >
              {loading === 'github' ? 'Redirecting...' : 'Continue with GitHub'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { icon: PlayCircle, title: 'YouTube Watch Bars', desc: 'Auto-synced via Manifest V3 Chrome extension + manual unit counters.' },
            { icon: Code2, title: 'SM-2 DSA Queue', desc: 'Hint-flagged problems automatically resurface at 3, 7, and 21 days.' },
            { icon: Globe, title: 'Proof-of-Work /u/handle', desc: 'Shareable public profile with verified streaks, roadmaps, and projects.' },
            { icon: ShieldCheck, title: 'India Opportunity Radar', desc: 'MAANG, GSoC, NPTEL & hackathons filtered by your graduation year.' }
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass-card rounded-2xl p-4 space-y-2">
              <Icon className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-sm text-white">{title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="text-center text-xs text-slate-500 pt-6 border-t border-slate-800/70">
        VYORA — Progress, in motion. · Built with Next.js 15 &amp; Supabase.
      </footer>
    </main>
  );
}
