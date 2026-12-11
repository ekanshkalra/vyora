'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { useTheme } from '@/components/ThemeProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type { Profile, TargetTrack } from '@/types/database';
import { Check, Copy, ExternalLink, Save, KeyRound, Globe, Plus, Sun, Moon } from 'lucide-react';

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
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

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
      toast({ title: 'Extension API key copied', tone: 'success' });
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
      toast({ title: 'Settings saved', tone: 'success' });
      router.refresh();
    }
  }

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar handle={savedHandle || undefined} streakDays={streakDays} />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Account & Preferences"
          title="Profile & Settings"
          description="Update your academic details, roadmap baseline, external platform handles, theme preference, and extension key."
          actions={
            savedHandle &&
            isPublic && (
              <Link href={`/u/${savedHandle}`}>
                <Button type="button" variant="secondary">
                  View /u/{savedHandle} <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </Link>
            )
          }
        />

        {savedMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--success-soft)] border border-[var(--success)]/30 text-sm font-medium text-[var(--success)] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" /> {savedMsg} Your profile settings have been updated.
          </div>
        )}

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--error-soft)] border border-[var(--error)]/30 text-sm text-[var(--error)]">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <Card className="p-6 space-y-4">
            <Skeleton className="h-5 w-48" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="h-24 w-full" />
          </Card>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            {/* Identity & Academic */}
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader>
                <div>
                  <CardTitle>Identity &amp; Academic Profile</CardTitle>
                  <CardDescription>Displayed on your workspace overview, resume header, and public profile</CardDescription>
                </div>
              </CardHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="set-name">Full Name</FieldLabel>
                  <Input
                    id="set-name"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="set-handle">Public Handle *</FieldLabel>
                  <div className="flex items-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)] overflow-hidden h-9">
                    <span className="px-3 h-full flex items-center text-xs font-mono text-[var(--text-muted)] bg-[var(--bg-elevated)] border-r border-[var(--border)]">
                      /u/
                    </span>
                    <input
                      id="set-handle"
                      required
                      value={handle}
                      onChange={e => {
                        setHandle(e.target.value);
                        if (handleError) setHandleError('');
                      }}
                      placeholder="your_handle"
                      className="w-full h-full px-3 bg-transparent text-sm text-[var(--text-primary)] font-mono focus:outline-none"
                    />
                  </div>
                  {handleError && <p className="text-xs text-[var(--error)] mt-1">{handleError}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="set-college">College / University</FieldLabel>
                  <Input
                    id="set-college"
                    value={college}
                    onChange={e => setCollege(e.target.value)}
                    placeholder="e.g. PIET Panipat"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="set-branch">Branch</FieldLabel>
                  <Input
                    id="set-branch"
                    value={branch}
                    onChange={e => setBranch(e.target.value)}
                    placeholder="AI/ML"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <FieldLabel htmlFor="set-year">Current Year</FieldLabel>
                  <Select
                    id="set-year"
                    value={currentYear}
                    onChange={e => setCurrentYear(Number(e.target.value))}
                  >
                    <option value={1}>1st Year</option>
                    <option value={2}>2nd Year</option>
                    <option value={3}>3rd Year</option>
                    <option value={4}>4th Year</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="set-grad">Graduation Year</FieldLabel>
                  <Input
                    id="set-grad"
                    type="number"
                    min={2024}
                    max={2035}
                    value={gradYear}
                    onChange={e => setGradYear(Number(e.target.value))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="set-mins">Daily Study Minutes</FieldLabel>
                  <Input
                    id="set-mins"
                    type="number"
                    min={30}
                    max={600}
                    value={dailyMinutes}
                    onChange={e => setDailyMinutes(Number(e.target.value))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="set-track">Target Track</FieldLabel>
                  <Select
                    id="set-track"
                    value={targetTrack}
                    onChange={e => setTargetTrack(e.target.value as TargetTrack)}
                  >
                    <option value="sde_aiml">SDE + AI/ML</option>
                    <option value="sde">SDE</option>
                    <option value="aiml">AI / ML</option>
                    <option value="fullstack">Full-Stack</option>
                    <option value="datascience">Data Science</option>
                  </Select>
                </div>
              </div>
            </Card>

            {/* Theme Preferences */}
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader>
                <div>
                  <CardTitle>Appearance</CardTitle>
                  <CardDescription>Choose your preferred workspace theme across all devices</CardDescription>
                </div>
              </CardHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`vyora-press flex items-center justify-between p-4 rounded-xl border text-left transition-colors ${
                    theme === 'dark'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#111318] border border-[#2A303B] flex items-center justify-center">
                      <Moon className="w-4 h-4 text-[#8B7CF6]" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">Dark Mode</div>
                      <div className="text-xs text-[var(--text-muted)]">Primary low-glare studio palette</div>
                    </div>
                  </div>
                  {theme === 'dark' && <Check className="w-4 h-4 text-[var(--accent)]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`vyora-press flex items-center justify-between p-4 rounded-xl border text-left transition-colors ${
                    theme === 'light'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#F8F9FB] border border-[#E2E6EE] flex items-center justify-center">
                      <Sun className="w-4 h-4 text-[#6E5CE6]" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">Light Mode</div>
                      <div className="text-xs text-[var(--text-muted)]">High-clarity daylight workspace</div>
                    </div>
                  </div>
                  {theme === 'light' && <Check className="w-4 h-4 text-[var(--accent)]" />}
                </button>
              </div>
            </Card>

            {/* Connected Platforms & Visibility */}
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader>
                <div>
                  <CardTitle>Connected Platforms &amp; Visibility</CardTitle>
                  <CardDescription>Handles used for profile syncing and public proof-of-work sharing</CardDescription>
                </div>
              </CardHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="set-lc">LeetCode Username</FieldLabel>
                  <Input
                    id="set-lc"
                    value={leetcodeUsername}
                    onChange={e => setLeetcodeUsername(e.target.value)}
                    placeholder="e.g. ekansh_dev"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="set-gh">GitHub Username</FieldLabel>
                  <Input
                    id="set-gh"
                    value={githubUsername}
                    onChange={e => setGithubUsername(e.target.value)}
                    placeholder="e.g. ekanshkalra"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border)] cursor-pointer">
                <div className="flex items-start gap-3">
                  <Globe className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-[var(--text-primary)]">Public Proof-of-Work Profile</div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Allow recruiters and peers to view your verified streaks, DSA count, and featured projects at{' '}
                      <span className="font-mono">/u/{handle || 'handle'}</span>.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={e => setIsPublic(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] shrink-0"
                />
              </label>
            </Card>

            {/* Known Skills */}
            <Card className="p-5 sm:p-6 space-y-3">
              <CardHeader>
                <div>
                  <CardTitle>Known Skills Baseline</CardTitle>
                  <CardDescription>Topics included in your technical baseline and resume summary</CardDescription>
                </div>
              </CardHeader>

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
                          : 'bg-[var(--bg-canvas)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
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
            </Card>

            {/* Chrome Extension API Key */}
            <Card className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[var(--accent)]" />
                <CardTitle>Chrome Extension API Key</CardTitle>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Paste this read-only key into the VYORA Chrome Extension popup to auto-sync YouTube watch bars and study docs.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="text"
                  readOnly
                  value={extensionApiKey}
                  aria-label="Extension API Key"
                  className="font-mono text-xs select-all"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={copyApiKey}
                  disabled={!extensionApiKey}
                  className="shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--success)]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Key
                    </>
                  )}
                </Button>
              </div>
            </Card>

            <div className="flex justify-end pt-1">
              <Button type="submit" size="lg" loading={saving}>
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
