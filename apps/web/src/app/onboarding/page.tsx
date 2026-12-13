'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { useProfile } from '@/components/ProfileProvider';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import type { TargetTrack } from '@/types/database';
import { ArrowRight, Check, Plus, Sun, Moon } from 'lucide-react';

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
  const { theme, toggleTheme } = useTheme();
  const { session, refreshProfile } = useProfile();
  const { toast } = useToast();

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
    setKnownSkills(prev => (prev.includes(tag) ? prev.filter(s => s !== tag) : [...prev, tag]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedCollege = college.trim();
    if (!trimmedName) {
      toast({
        title: 'Full name is required',
        description: 'Please enter a valid full name (whitespace alone is not allowed).',
        tone: 'error'
      });
      return;
    }
    if (!trimmedCollege) {
      toast({
        title: 'College / University is required',
        description: 'Please enter your college or university.',
        tone: 'error'
      });
      return;
    }

    setSaving(true);

    let userId = session?.user?.id;
    if (!userId) {
      const { data: { session: fresh } } = await supabase.auth.getSession();
      userId = fresh?.user?.id;
    }

    if (!userId) {
      setSaving(false);
      router.replace('/');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: trimmedName,
        college: trimmedCollege,
        branch: branch.trim() || 'CS / AI & ML',
        current_year: currentYear,
        grad_year: gradYear,
        target_track: targetTrack,
        daily_minutes: Math.min(600, Math.max(30, Number(dailyMinutes) || 150)),
        known_skills: knownSkills,
        onboarding_completed: true
      })
      .eq('id', userId);

    if (error) {
      setSaving(false);
      toast({ title: 'Could not save setup', description: error.message, tone: 'error' });
      return;
    }

    if (knownSkills.length > 0) {
      const { data: nodes } = await supabase
        .from('roadmap_nodes')
        .select('id, roadmap_id, skill_tag')
        .in('skill_tag', knownSkills);

      if (nodes && nodes.length > 0) {
        await supabase.from('user_roadmap_progress').upsert(
          nodes.map((n: { id: string; roadmap_id: string }) => ({
            user_id: userId,
            roadmap_id: n.roadmap_id,
            node_id: n.id,
            status: 'skipped'
          })),
          { onConflict: 'user_id,node_id' }
        );
      }
    }

    await refreshProfile(true);
    toast({ title: 'Workspace initialized', tone: 'success' });
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--bg-canvas)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-semibold text-xs">
              V
            </div>
            <span className="font-semibold text-sm tracking-tight">VYORA Setup</span>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8 vyora-enter">
        <div className="space-y-2 pb-6 border-b border-[var(--border)]">
          <Badge variant="accent">Adaptive Onboarding</Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Configure your workspace in 60 seconds
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Topics you already know are automatically marked as skipped so your roadmap starts on your next milestone.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="divide-y divide-[var(--border)]">
          <section className="pb-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="onb-name">Full Name *</FieldLabel>
                <Input
                  id="onb-name"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div>
                <FieldLabel htmlFor="onb-college">College / University *</FieldLabel>
                <Input
                  id="onb-college"
                  required
                  value={college}
                  onChange={e => setCollege(e.target.value)}
                  placeholder="e.g. PIET Panipat"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <FieldLabel htmlFor="onb-branch">Branch</FieldLabel>
                <Input id="onb-branch" value={branch} onChange={e => setBranch(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="onb-year">Current Year</FieldLabel>
                <Select
                  id="onb-year"
                  value={currentYear}
                  onChange={e => setCurrentYear(Number(e.target.value))}
                >
                  <option value={1}>1st Year</option>
                  <option value={2}>2nd Year</option>
                  <option value={3}>3rd Year</option>
                  <option value={4}>4th Year</option>
                  <option value={5}>5th Year</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="onb-grad">Grad Year</FieldLabel>
                <Input
                  id="onb-grad"
                  type="number"
                  min={2024}
                  max={2035}
                  value={gradYear}
                  onChange={e => setGradYear(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="onb-mins">Daily Mins</FieldLabel>
                <Input
                  id="onb-mins"
                  type="number"
                  min={30}
                  max={600}
                  value={dailyMinutes}
                  onChange={e => setDailyMinutes(Number(e.target.value))}
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="onb-track">Primary Career Track</FieldLabel>
              <Select
                id="onb-track"
                value={targetTrack}
                onChange={e => setTargetTrack(e.target.value as TargetTrack)}
              >
                <option value="sde_aiml">Both SDE + AI/ML (C++ First + Python)</option>
                <option value="sde">Software Engineering (SDE)</option>
                <option value="aiml">AI / Machine Learning</option>
                <option value="fullstack">Full-Stack Web Engineering</option>
                <option value="datascience">Data Science &amp; Analytics</option>
              </Select>
            </div>
          </section>

          <section className="py-6 space-y-3">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Already Completed (Auto-Skip on Roadmap)
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Select foundations you have already mastered.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {KNOWN_SKILL_OPTIONS.map(sk => {
                const active = knownSkills.includes(sk.tag);
                return (
                  <button
                    key={sk.tag}
                    type="button"
                    onClick={() => toggleSkill(sk.tag)}
                    className={`vyora-press flex items-center gap-2.5 text-left px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-secondary)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-strong)] text-[var(--text-muted)]'
                      }`}
                    >
                      {active ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    </span>
                    <span>{sk.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="pt-6 flex justify-end">
            <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto">
              {saving ? 'Building workspace...' : 'Launch Workspace'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
