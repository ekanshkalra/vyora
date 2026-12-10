'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { Opportunity } from '@/types/database';
import { ExternalLink, Users, Plus, Check } from 'lucide-react';

interface PodSummary {
  id: string;
  name: string;
  college_tag: string;
  invite_code: string;
  members: { full_name: string; handle: string; streak_days: number; total_study_minutes: number }[];
}

export default function OpportunitiesAndPodsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [userYear, setUserYear] = useState<number>(1);
  const [onlyMyYear, setOnlyMyYear] = useState(true);
  const [catFilter, setCatFilter] = useState('ALL');
  const [trackedIds, setTrackedIds] = useState<Record<string, boolean>>({});

  // Pods state
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [podName, setPodName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [podMsg, setPodMsg] = useState('');

  async function loadAll() {
    const { data: { user } } = await supabase.auth.getUser();
    const [{ data: opps }, { data: prof }, { data: apps }] = await Promise.all([
      supabase.from('opportunities').select('*').eq('is_verified', true).order('created_at', { ascending: false }),
      user ? supabase.from('profiles').select('current_year, college').eq('id', user.id).single() : Promise.resolve({ data: null }),
      user ? supabase.from('user_applications').select('opportunity_id').eq('user_id', user.id) : Promise.resolve({ data: [] })
    ]);
    setOpportunities((opps || []) as Opportunity[]);
    if (prof?.current_year) setUserYear(prof.current_year);
    const tMap: Record<string, boolean> = {};
    (apps || []).forEach((a: { opportunity_id: string | null }) => { if (a.opportunity_id) tMap[a.opportunity_id] = true; });
    setTrackedIds(tMap);

    if (user) {
      const { data: memberships } = await supabase
        .from('pod_members')
        .select('pod_id, study_pods(id, name, college_tag, invite_code)')
        .eq('user_id', user.id);

      const loadedPods: PodSummary[] = [];
      for (const m of (memberships || []) as any[]) {
        if (!m.study_pods) continue;
        const { data: mems } = await supabase
          .from('pod_members')
          .select('profiles(full_name, handle, streak_days, total_study_minutes)')
          .eq('pod_id', m.study_pods.id);
        loadedPods.push({
          ...m.study_pods,
          members: (mems || []).map((x: any) => x.profiles).filter(Boolean)
        });
      }
      setPods(loadedPods);
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function trackOpportunity(opp: Opportunity) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('user_applications').insert({
      user_id: user.id,
      opportunity_id: opp.id,
      company: opp.company,
      role_title: opp.role_title,
      status: 'interested'
    });
    setTrackedIds(prev => ({ ...prev, [opp.id]: true }));
  }

  async function createPod(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !podName.trim()) return;
    const { data: pod } = await supabase.from('study_pods').insert({
      name: podName.trim(),
      created_by: user.id
    }).select().single();
    if (pod) {
      await supabase.from('pod_members').insert({ pod_id: pod.id, user_id: user.id, role: 'leader' });
      setPodName('');
      setPodMsg(`Created pod! Share invite code: ${pod.invite_code}`);
      loadAll();
    }
  }

  async function joinPod(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !inviteCode.trim()) return;
    const { data: pod } = await supabase
      .from('study_pods')
      .select('id, name')
      .eq('invite_code', inviteCode.trim().toUpperCase())
      .single();
    if (!pod) {
      setPodMsg('No pod found with that invite code.');
      return;
    }
    await supabase.from('pod_members').insert({ pod_id: pod.id, user_id: user.id, role: 'member' });
    setInviteCode('');
    setPodMsg(`Joined ${pod.name}!`);
    loadAll();
  }

  const visibleOpps = opportunities.filter(o => {
    if (onlyMyYear && !(o.eligible_years || []).includes(userYear)) return false;
    if (catFilter !== 'ALL' && o.category !== catFilter) return false;
    return true;
  });

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* India Opportunity Radar */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">India Opportunity Radar</h1>
              <p className="text-sm text-slate-400">Verified internships, NPTEL courses, GSoC, and hackathons filtered by your graduation year.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
                <input type="checkbox" checked={onlyMyYear} onChange={e => setOnlyMyYear(e.target.checked)} className="accent-emerald-500" />
                Eligible for Year {userYear} Only
              </label>
              <select value={catFilter} onChange={e => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                <option value="ALL">All Categories</option>
                <option value="internship">Internships</option>
                <option value="nptel">NPTEL</option>
                <option value="gsoc">GSoC / Open Source</option>
                <option value="hackathon">Hackathons</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleOpps.map(opp => (
              <article key={opp.id} className="glass-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold uppercase">{opp.category}</span>
                    <span className="text-slate-400">Years: {(opp.eligible_years || []).join(', ')}</span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-2">{opp.company}</h3>
                  <p className="text-xs text-slate-300 mt-0.5">{opp.role_title}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{opp.location}</p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {(opp.tags || []).map(t => (
                      <span key={t} className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300">{t}</span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <a href={opp.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300">
                    Official Portal <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={trackedIds[opp.id]}
                    onClick={() => trackOpportunity(opp)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      trackedIds[opp.id]
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {trackedIds[opp.id] ? <><Check className="w-3.5 h-3.5" /> Tracked</> : '+ Track'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Accountability Pods */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" /> Accountability Pods (3–5 Student Squads)
            </h2>
            <p className="text-xs text-slate-400">Create a private squad with friends from your campus or join via invite code to track streaks together.</p>
          </div>

          {podMsg && <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">{podMsg}</div>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form onSubmit={createPod} className="glass-card rounded-2xl p-4 flex gap-2">
              <input value={podName} onChange={e => setPodName(e.target.value)} placeholder="New squad name (e.g. PIET DSA Grinders)" className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white">
                <Plus className="w-4 h-4" /> Create
              </button>
            </form>
            <form onSubmit={joinPod} className="glass-card rounded-2xl p-4 flex gap-2">
              <input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="Enter 8-char invite code" className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white uppercase font-mono" />
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white">
                Join Pod
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pods.map(pod => (
              <div key={pod.id} className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white">{pod.name}</h3>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300">
                    Code: {pod.invite_code}
                  </span>
                </div>
                <div className="divide-y divide-slate-800">
                  {pod.members
                    .sort((a, b) => b.streak_days - a.streak_days)
                    .map((m, idx) => (
                      <div key={m.handle} className="py-2 flex items-center justify-between text-xs">
                        <span className="text-slate-200 font-medium">#{idx + 1} {m.full_name || `@${m.handle}`}</span>
                        <span className="font-mono text-amber-300">{m.streak_days}d · {(m.total_study_minutes / 60).toFixed(1)}h</span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
