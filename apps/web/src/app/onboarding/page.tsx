'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { TargetTrack } from '@/types/database';

const KNOWN_SKILL_OPTIONS = [
  { tag: 'cpp_basics', label: 'C++ Basics (Variables, Loops, Functions, Arrays, Strings)' },
  { tag: 'cpp_pointers', label: 'C++ Pointers & References' },
  { tag: 'cpp_oop', label: 'C++ OOP (Classes, Inheritance, Polymorphism)' },
  { tag: 'cpp_stl', label: 'C++ STL & Big-O Complexity' },
  { tag: 'python_data', label: 'Python Basics + NumPy / Pandas' },
  { tag: 'dsa_arrays', label: 'Arrays, Hashing & Two Pointers' }
];

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('AI / ML');
  const [currentYear, setCurrentYear] = useState(1);
  const [gradYear, setGradYear] = useState(2030);
  const [targetTrack, setTargetTrack] = useState<TargetTrack>('sde_aiml');
  const [dailyMinutes, setDailyMinutes] = useState(150);
  const [knownSkills, setKnownSkills] = useState<string[]>(['cpp_basics']);
  const [saving, setSaving] = useState(false);

  function toggleSkill(tag: string) {
    setKnownSkills(prev => prev.includes(tag) ? prev.filter(s => s !== tag) : [...prev, tag]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push('/');
      return;
    }

    await supabase.from('profiles').update({
      full_name: fullName.trim(),
      college: college.trim(),
      branch: branch.trim(),
      current_year: currentYear,
      grad_year: gradYear,
      target_track: targetTrack,
      daily_minutes: dailyMinutes,
      known_skills: knownSkills,
      onboarding_completed: true
    }).eq('id', user.id);

    // Auto-skip roadmap nodes matching already-known skills
    if (knownSkills.length > 0) {
      const { data: nodes } = await supabase
        .from('roadmap_nodes')
        .select('id, roadmap_id, skill_tag')
        .in('skill_tag', knownSkills);

      if (nodes && nodes.length > 0) {
        await supabase.from('user_roadmap_progress').upsert(
          nodes.map(n => ({
            user_id: user.id,
            roadmap_id: n.roadmap_id,
            node_id: n.id,
            status: 'skipped'
          })),
          { onConflict: 'user_id,node_id' }
        );
      }
    }

    router.push('/dashboard');
    router.refresh();
  }

  return (
    <main className="min-h-screen max-w-2xl mx-auto px-4 py-12">
      <div className="glass-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">VYORA Adaptive Setup</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Tailor your roadmap in 60 seconds</h1>
          <p className="text-sm text-slate-400 mt-1">Topics you already know are automatically marked as skipped so you start right where you left off.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
              <input required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your name" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">College / University *</label>
              <input required value={college} onChange={e => setCollege(e.target.value)} placeholder="e.g. PIET Panipat" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Branch</label>
              <input value={branch} onChange={e => setBranch(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Current Year</label>
              <select value={currentYear} onChange={e => setCurrentYear(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
                <option value={1}>1st Year</option>
                <option value={2}>2nd Year</option>
                <option value={3}>3rd Year</option>
                <option value={4}>4th Year</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Grad Year</label>
              <input type="number" value={gradYear} onChange={e => setGradYear(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Daily Mins</label>
              <input type="number" min={30} max={480} value={dailyMinutes} onChange={e => setDailyMinutes(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Primary Career Track</label>
            <select value={targetTrack} onChange={e => setTargetTrack(e.target.value as TargetTrack)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              <option value="sde_aiml">Both SDE + AI/ML (C++ First + Python)</option>
              <option value="sde">Software Engineering (SDE)</option>
              <option value="aiml">AI / Machine Learning</option>
              <option value="fullstack">Full-Stack Web Engineering</option>
              <option value="datascience">Data Science &amp; Analytics</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-2">Already Completed (Auto-Skip on Roadmap)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {KNOWN_SKILL_OPTIONS.map(sk => {
                const active = knownSkills.includes(sk.tag);
                return (
                  <button
                    key={sk.tag}
                    type="button"
                    onClick={() => toggleSkill(sk.tag)}
                    className={`text-left px-3 py-2.5 rounded-xl text-xs font-medium border transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}{sk.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-60"
          >
            {saving ? 'Building your VYORA workspace...' : 'Launch My VYORA Workspace →'}
          </button>
        </form>
      </div>
    </main>
  );
}
