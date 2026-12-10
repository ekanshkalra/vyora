'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { generateAtsLatex } from '@/lib/resumeLatex';
import type { Profile, PortfolioProject } from '@/types/database';
import { Download, Printer, Plus } from 'lucide-react';

export default function ResumeBuilderPage() {
  const supabase = useMemo(() => createClient(), []);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [dsaCount, setDsaCount] = useState(0);

  // New project form
  const [title, setTitle] = useState('');
  const [stack, setStack] = useState('C++, OOP, STL');
  const [repoUrl, setRepoUrl] = useState('');
  const [impact, setImpact] = useState('');

  async function loadAll() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: prof }, { data: projs }, { count }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('projects').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('dsa_problems').select('id', { count: 'exact', head: true }).eq('user_id', user.id)
    ]);
    if (prof) setProfile(prof as Profile);
    setProjects((projs || []) as PortfolioProject[]);
    setDsaCount(count || 0);
  }

  useEffect(() => { loadAll(); }, []);

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !title.trim()) return;
    const { data } = await supabase.from('projects').insert({
      user_id: profile.id,
      title: title.trim(),
      window_label: '2026–2027',
      tech_stack: stack.split(',').map(s => s.trim()).filter(Boolean),
      repo_url: repoUrl.trim(),
      impact_summary: impact.trim(),
      is_featured: true
    }).select().single();
    if (data) {
      setProjects(prev => [data as PortfolioProject, ...prev]);
      setTitle('');
      setRepoUrl('');
      setImpact('');
    }
  }

  function downloadTex() {
    if (!profile) return;
    const tex = generateAtsLatex(profile, projects.filter(p => p.is_featured), dsaCount, profile.known_skills || []);
    const blob = new Blob([tex], { type: 'application/x-tex' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.handle}_vyora_resume.tex`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen">
      <div className="print:hidden"><Navbar handle={profile?.handle} streakDays={profile?.streak_days} /></div>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Project-to-Resume ATS Builder</h1>
            <p className="text-sm text-slate-400">Auto-compiles your verified VYORA profile, DSA count, and featured projects into an ATS-ready 1-page resume.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={downloadTex} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white">
              <Download className="w-4 h-4" /> Export LaTeX (.tex)
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700">
              <Printer className="w-4 h-4" /> Print / PDF
            </button>
          </div>
        </div>

        {/* Add Project Form */}
        <form onSubmit={addProject} className="glass-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
          <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Project Title" className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          <input value={stack} onChange={e => setStack(e.target.value)} placeholder="Tech stack (comma separated)" className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          <input value={repoUrl} onChange={e => setRepoUrl(e.target.value)} placeholder="GitHub Repo URL" className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-500 text-white">
            <Plus className="w-4 h-4" /> Add Project
          </button>
          <input value={impact} onChange={e => setImpact(e.target.value)} placeholder="One-line measurable impact bullet for resume..." className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
        </form>

        {/* Live 1-Page ATS Print Preview */}
        <section className="bg-white text-slate-900 rounded-2xl p-8 shadow-2xl space-y-5 print:shadow-none print:p-0">
          <div className="text-center border-b border-slate-300 pb-4">
            <h2 className="text-2xl font-extrabold tracking-tight">{profile?.full_name || 'Your Name'}</h2>
            <p className="text-xs text-slate-600 mt-1">
              {profile?.college || 'College'} · {profile?.branch || 'AI/ML'} (Class of {profile?.grad_year || 2030})
              {profile?.github_username ? ` · github.com/${profile.github_username}` : ''}
              {profile?.handle ? ` · vyora.app/u/${profile.handle}` : ''}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">Education &amp; Technical Summary</h3>
            <p className="text-xs mt-2">
              <b>{profile?.college || 'University'}</b> — B.Tech in {profile?.branch || 'CS / AI & ML'} (Year {profile?.current_year || 1})
            </p>
            <p className="text-xs mt-1">
              <b>Verified DSA Practice:</b> {dsaCount}+ logged problems {profile?.leetcode_username ? `(LeetCode: ${profile.leetcode_username})` : ''} · <b>Skills:</b> {(profile?.known_skills || ['C++', 'Python', 'DSA', 'SQL', 'Git']).join(', ')}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">Projects</h3>
            <div className="space-y-3 mt-2">
              {projects.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Add a project above to populate your live ATS resume.</p>
              ) : (
                projects.map(p => (
                  <div key={p.id}>
                    <div className="flex justify-between text-xs font-bold">
                      <span>{p.title} <span className="font-normal text-slate-600">| {(p.tech_stack || []).join(', ')}</span></span>
                      <span className="text-slate-600">{p.window_label}</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-0.5">• {p.impact_summary || 'Designed, implemented, and documented end-to-end engineering project.'}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
