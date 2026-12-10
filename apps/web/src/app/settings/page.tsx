'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { Profile, TargetTrack } from '@/types/database';
import { Check, Copy, ExternalLink, Save, KeyRound, Globe } from 'lucide-react';

const KNOWN_SKILL_OPTIONS = [
  { tag: 'cpp_basics', label: 'C++ Basics (Variables, Loops, Functions, Arrays, Strings)' },
  { tag: 'cpp_pointers', label: 'C++ Pointers & References' },
  { tag: 'cpp_oop', label: 'C++ OOP (Classes, Inheritance, Polymorphism)' },
  { tag: 'cpp_stl', label: 'C++ STL & Big-O Complexity' },
  { tag: 'python_data', label: 'Python Basics + NumPy / Pandas' },
  { tag: 'dsa_arrays', label: 'Arrays, Hashing & Two Pointers' }
];

export default function SettingsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState('');
  const [streakDays, setStreakDays] = useState(0);
  const [savedHandle, setSavedHandle] = useState('');

  // Editable profile fields
  const [fullName, setFullName] = useState('');
  const [handle, setHandle] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('AI/ML');
  const [currentYear, setCurrentYear] = useState(1);
  const [gradYear, setGradYear] = useState(2030);
  const [targetTrack, setTargetTrack] = useState<TargetTrack>('sde_aiml');
  const [dailyMinutes, setDailyMinutes] = useState(150);
  const [leetcodeUsername, setLeetcodeUsername] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [knownSkills, setKnownSkills] = useState<string[]>([]);
  const [extensionApiKey, setExtensionApiKey] = useState('');

  // Feedback state
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [handleError, setHandleError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        router.push('/');
        return;
      }

      setUserId(user.id);
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (!active) return;

      if (error) {
        setErrorMsg(error.message || 'Failed to load profile.');
      } else if (data) {
        const prof = data as Profile;
        setFullName(prof.full_name || '');
        setHandle(prof.handle || '');
        setSavedHandle(prof.handle || '');
        setCollege(prof.college || '');
        setBranch(prof.branch || 'AI/ML');
        setCurrentYear(Math.min(4, Math.max(1, prof.current_year || 1)));
        setGradYear(prof.grad_year || 2030);
        setTargetTrack(prof.target_track || 'sde_aiml');
        setDailyMinutes(prof.daily_minutes || 150);
        setLeetcodeUsername(prof.leetcode_username || '');
        setGithubUsername(prof.github_username || '');
        setIsPublic(Boolean(prof.is_public));
        setKnownSkills(Array.isArray(prof.known_skills) ? prof.known_skills : []);
        setExtensionApiKey(prof.extension_api_key || '');
        setStreakDays(prof.streak_days || 0);
      }

      setLoading(false);
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  function toggleSkill(tag: string) {
    setKnownSkills(prev => (prev.includes(tag) ? prev.filter(s => s !== tag) : [...prev, tag]));
  }

  async function copyApiKey() {
    if (!extensionApiKey) return;
    try {
      await navigator.clipboard.writeText(extensionApiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Could not copy to clipboard. Please copy the key manually.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;

    setSavedMsg('');
    setErrorMsg('');
    setHandleError('');

    const normalizedHandle = handle.trim().toLowerCase().replace(/^@+/, '');
    if (normalizedHandle.length < 3 || normalizedHandle.length > 32) {
      setHandleError('Public handle must be between 3 and 32 characters.');
      return;
    }
    if (!/^[a-z0-9_-]+$/.test(normalizedHandle)) {
      setHandleError('Handle can only contain lowercase letters, numbers, underscores, and hyphens.');
      return;
    }

    const boundedDailyMinutes = Math.min(600, Math.max(30, Number(dailyMinutes) || 150));

    setSaving(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        handle: normalizedHandle,
        college: college.trim(),
        branch: branch.trim(),
        current_year: Math.min(4, Math.max(1, Number(currentYear) || 1)),
        grad_year: Number(gradYear) || 2030,
        target_track: targetTrack,
        daily_minutes: boundedDailyMinutes,
        leetcode_username: leetcodeUsername.trim(),
        github_username: githubUsername.trim(),
        is_public: isPublic,
        known_skills: knownSkills,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select()
      .single();

    setSaving(false);

    if (error) {
      const msg = error.message.toLowerCase();
      if (error.code === '23505' || msg.includes('duplicate') || msg.includes('unique') || msg.includes('handle')) {
        setHandleError('That public handle is already taken. Please choose another one.');
      } else {
        setErrorMsg(error.message || 'Failed to save profile changes.');
      }
      return;
    }

    if (data) {
      const updated = data as Profile;
      setHandle(updated.handle);
      setSavedHandle(updated.handle);
      setDailyMinutes(updated.daily_minutes);
      setSavedMsg('Saved!');
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar handle={savedHandle || undefined} streakDays={streakDays} />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Account &amp; Profile</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Profile &amp; Settings</h1>
            <p className="text-sm text-slate-400">
              Update your academic profile, roadmap track, platform usernames, and Chrome extension sync key anytime.
            </p>
          </div>
          {savedHandle && isPublic && (
            <Link
              href={`/u/${savedHandle}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 self-start"
            >
              View /u/{savedHandle} <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {savedMsg && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-sm font-semibold text-emerald-300 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" /> {savedMsg} Your profile settings have been updated.
          </div>
        )}

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm text-rose-300">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="glass-card rounded-2xl p-6 space-y-4 animate-pulse">
            <div className="h-5 w-48 rounded bg-slate-800" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-10 rounded-xl bg-slate-800/80" />
              <div className="h-10 rounded-xl bg-slate-800/80" />
              <div className="h-10 rounded-xl bg-slate-800/80" />
              <div className="h-10 rounded-xl bg-slate-800/80" />
            </div>
            <div className="h-28 rounded-xl bg-slate-800/60" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Identity &amp; Academic Details</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Full Name</label>
                  <input
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Public Handle *</label>
                  <div className="flex items-center rounded-xl bg-slate-900 border border-slate-700 overflow-hidden">
                    <span className="px-3 py-2 text-xs font-mono text-slate-400 bg-slate-800/70 border-r border-slate-700">/u/</span>
                    <input
                      required
                      value={handle}
                      onChange={e => {
                        setHandle(e.target.value);
                        if (handleError) setHandleError('');
                      }}
                      placeholder="your_handle"
                      className="w-full px-3 py-2 bg-transparent text-sm text-white font-mono focus:outline-none"
                    />
                  </div>
                  {handleError && <p className="text-xs text-rose-400 mt-1">{handleError}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">College / University</label>
                  <input
                    value={college}
                    onChange={e => setCollege(e.target.value)}
                    placeholder="e.g. PIET Panipat"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Branch</label>
                  <input
                    value={branch}
                    onChange={e => setBranch(e.target.value)}
                    placeholder="AI/ML"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Current Year</label>
                  <select
                    value={currentYear}
                    onChange={e => setCurrentYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  >
                    <option value={1}>1st Year</option>
                    <option value={2}>2nd Year</option>
                    <option value={3}>3rd Year</option>
                    <option value={4}>4th Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Graduation Year</label>
                  <input
                    type="number"
                    min={2024}
                    max={2035}
                    value={gradYear}
                    onChange={e => setGradYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Daily Study Minutes</label>
                  <input
                    type="number"
                    min={30}
                    max={600}
                    value={dailyMinutes}
                    onChange={e => setDailyMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Target Track</label>
                  <select
                    value={targetTrack}
                    onChange={e => setTargetTrack(e.target.value as TargetTrack)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  >
                    <option value="sde_aiml">SDE + AI/ML</option>
                    <option value="sde">SDE</option>
                    <option value="aiml">AI / ML</option>
                    <option value="fullstack">Full-Stack</option>
                    <option value="datascience">Data Science</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Connected Platforms &amp; Visibility</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">LeetCode Username</label>
                  <input
                    value={leetcodeUsername}
                    onChange={e => setLeetcodeUsername(e.target.value)}
                    placeholder="e.g. ekansh_dev"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">GitHub Username</label>
                  <input
                    value={githubUsername}
                    onChange={e => setGithubUsername(e.target.value)}
                    placeholder="e.g. ekanshkalra"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-white">Public Proof-of-Work Profile</div>
                    <div className="text-xs text-slate-400">
                      Allow recruiters and peers to view your verified streaks, DSA count, and featured projects at /u/{handle || 'handle'}.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={e => setIsPublic(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>
            </section>

            <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Known Skills (Onboarding Baseline)</h2>
                <p className="text-xs text-slate-400 mt-0.5">Select the topics you already know well.</p>
              </div>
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
            </section>

            <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Chrome Extension API Key</h2>
              </div>
              <p className="text-xs text-slate-400">
                Paste this read-only key into the VYORA Chrome Extension popup to auto-sync YouTube watch bars and study docs.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={extensionApiKey}
                  aria-label="Extension API Key"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-emerald-300 select-all"
                />
                <button
                  type="button"
                  onClick={copyApiKey}
                  disabled={!extensionApiKey}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition disabled:opacity-50"
                >
                  {copied ? <><Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Key</>}
                </button>
              </div>
            </section>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/30 transition disabled:opacity-60"
              >
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
