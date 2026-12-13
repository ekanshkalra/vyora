'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { useTheme } from '@/components/ThemeProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type { Profile, TargetTrack } from '@/types/database';
import { Check, Copy, ExternalLink, Eye, EyeOff, Globe, Moon, Plus, RefreshCw, Save, Sun } from 'lucide-react';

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
  const {
    session,
    profile,
    authChecked,
    loading: profileLoading,
    error: profileError,
    refreshProfile,
    patchProfile
  } = useProfile();
  const { toast } = useToast();

  const [saving, setSaving] = useState(false);
  const [hydratedFromProfile, setHydratedFromProfile] = useState(false);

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

  // Feedback state
  const [copied, setCopied] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [handleError, setHandleError] = useState('');

  function clearSavedBanner() {
    if (savedMsg) setSavedMsg('');
    if (errorMsg) setErrorMsg('');
  }

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  useEffect(() => {
    if (!profile || hydratedFromProfile) return;
    setFullName(profile.full_name || '');
    setHandle(profile.handle || '');
    setCollege(profile.college || '');
    setBranch(profile.branch || 'AI/ML');
    setCurrentYear(Math.min(5, Math.max(1, profile.current_year || 1)));
    setGradYear(profile.grad_year || 2030);
    setTargetTrack(profile.target_track || 'sde_aiml');
    setDailyMinutes(profile.daily_minutes || 150);
    setLeetcodeUsername(profile.leetcode_username || '');
    setGithubUsername(profile.github_username || '');
    setIsPublic(Boolean(profile.is_public));
    setKnownSkills(Array.isArray(profile.known_skills) ? profile.known_skills : []);
    setHydratedFromProfile(true);
  }, [hydratedFromProfile, profile]);

  function toggleSkill(tag: string) {
    clearSavedBanner();
    setKnownSkills(prev => (prev.includes(tag) ? prev.filter(s => s !== tag) : [...prev, tag]));
  }

  async function rotateExtensionKey() {
    setRotatingKey(true);
    setErrorMsg('');
    try {
      const { data, error } = await supabase.rpc('rotate_extension_api_key');
      if (error || !data || typeof data !== 'string') {
        setErrorMsg(error?.message || 'Could not rotate extension API key.');
        return;
      }
      patchProfile({ extension_api_key: data });
      setRotateConfirmOpen(false);
      setCopied(false);
      toast({
        title: 'Extension key rotated',
        description: 'Update the new key in your Chrome extension popup.',
        tone: 'success'
      });
    } finally {
      setRotatingKey(false);
    }
  }

  async function copyApiKey() {
    if (!profile?.extension_api_key) return;
    try {
      await navigator.clipboard.writeText(profile.extension_api_key);
      setCopied(true);
      toast({ title: 'Extension API key copied', tone: 'success' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Could not copy to clipboard. Please copy the key manually.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    if (!userId) return;

    setSavedMsg('');
    setErrorMsg('');
    setHandleError('');

    const trimmedFullName = fullName.trim();
    if (!trimmedFullName) {
      setErrorMsg('Full name is required and cannot be blank.');
      return;
    }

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
    const boundedYear = Math.min(5, Math.max(1, Number(currentYear) || 1));

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedFullName,
          handle: normalizedHandle,
          college: college.trim(),
          branch: branch.trim(),
          current_year: boundedYear,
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

      if (error) {
        const msg = error.message.toLowerCase();
        if (error.code === '23505' || msg.includes('duplicate') || msg.includes('unique')) {
          setHandleError('That public handle is already taken. Please choose another one.');
        } else {
          setErrorMsg(error.message || 'Failed to save profile changes.');
        }
        return;
      }

      if (data) {
        const updated = data as Profile;
        setHandle(updated.handle);
        setDailyMinutes(updated.daily_minutes);
        patchProfile(updated);
        setSavedMsg('Saved!');
        toast({ title: 'Settings saved', tone: 'success' });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  const isLoading = profileLoading && !profile;

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Account & Preferences"
          title="Profile & Settings"
          description="Manage your academic profile, theme preference, platform integrations, and Chrome extension sync key."
          actions={
            profile?.handle &&
            isPublic && (
              <Link
                href={`/u/${profile.handle}`}
                className={buttonVariants({ variant: 'secondary', size: 'md' })}
              >
                View /u/{profile.handle} <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )
          }
        />

        {profileError && (
          <ErrorBanner
            title="Could not load profile settings"
            message={profileError}
            onRetry={() => refreshProfile(true)}
          />
        )}

        {savedMsg && (
          <div className="px-4 py-3 rounded-lg bg-[var(--success-soft)] border border-success/30 text-sm font-medium text-[var(--success)] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" /> {savedMsg} Your profile settings have been updated.
          </div>
        )}

        {errorMsg && (
          <div className="px-4 py-3 rounded-lg bg-[var(--error-soft)] border border-error/30 text-sm text-[var(--error)]">
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-6">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          /* Editorial 2-Column Sectioned Settings (Stripe / Linear style, NOT stacked boxes) */
          <form onSubmit={handleSave} className="divide-y divide-[var(--border)]">
            {/* Section 1: Identity & Academic */}
            <section className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Identity &amp; Academic</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Used across your workspace header, ATS resume sheet, and public proof-of-work URL.
                </p>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="set-name">Full Name *</FieldLabel>
                    <Input
                      id="set-name"
                      required
                      value={fullName}
                      onChange={e => {
                        clearSavedBanner();
                        setFullName(e.target.value);
                      }}
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-handle">Public Handle *</FieldLabel>
                    <div className="flex items-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)] overflow-hidden h-9">
                      <span className="px-3 h-full flex items-center text-xs font-mono text-[var(--text-muted)] bg-[var(--bg-secondary)] border-r border-[var(--border)]">
                        /u/
                      </span>
                      <input
                        id="set-handle"
                        required
                        value={handle}
                        onChange={e => {
                          clearSavedBanner();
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
                      onChange={e => {
                        clearSavedBanner();
                        setCollege(e.target.value);
                      }}
                      placeholder="e.g. PIET Panipat"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-branch">Branch</FieldLabel>
                    <Input
                      id="set-branch"
                      value={branch}
                      onChange={e => {
                        clearSavedBanner();
                        setBranch(e.target.value);
                      }}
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
                      onChange={e => {
                        clearSavedBanner();
                        setCurrentYear(Number(e.target.value));
                      }}
                    >
                      <option value={1}>1st Year</option>
                      <option value={2}>2nd Year</option>
                      <option value={3}>3rd Year</option>
                      <option value={4}>4th Year</option>
                      <option value={5}>5th Year</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-grad">Grad Year</FieldLabel>
                    <Input
                      id="set-grad"
                      type="number"
                      min={2024}
                      max={2035}
                      value={gradYear}
                      onChange={e => {
                        clearSavedBanner();
                        setGradYear(Number(e.target.value));
                      }}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-mins">Daily Minutes</FieldLabel>
                    <Input
                      id="set-mins"
                      type="number"
                      min={30}
                      max={600}
                      value={dailyMinutes}
                      onChange={e => {
                        clearSavedBanner();
                        setDailyMinutes(Number(e.target.value));
                      }}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-track">Target Track</FieldLabel>
                    <Select
                      id="set-track"
                      value={targetTrack}
                      onChange={e => {
                        clearSavedBanner();
                        setTargetTrack(e.target.value as TargetTrack);
                      }}
                    >
                      <option value="sde_aiml">SDE + AI/ML</option>
                      <option value="sde">SDE</option>
                      <option value="aiml">AI / ML</option>
                      <option value="fullstack">Full-Stack</option>
                      <option value="datascience">Data Science</option>
                    </Select>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Appearance */}
            <section className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Theme Preferences</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Applies immediately across all pages and persists in your browser.
                </p>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`vyora-press flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors ${
                    theme === 'dark'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-secondary)] border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#0B0B0A] border border-[#292825] flex items-center justify-center">
                      <Moon className="w-4 h-4 text-[#D6B87A]" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">Dark Mode</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Primary low-glare interface</div>
                    </div>
                  </div>
                  {theme === 'dark' && <Check className="w-4 h-4 text-[var(--accent)]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`vyora-press flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors ${
                    theme === 'light'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-secondary)] border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#F7F6F2] border border-[#DFDCD3] flex items-center justify-center">
                      <Sun className="w-4 h-4 text-[#7C5A16]" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">Light Mode</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Daylight high-clarity workspace</div>
                    </div>
                  </div>
                  {theme === 'light' && <Check className="w-4 h-4 text-[var(--accent)]" />}
                </button>
              </div>
            </section>

            {/* Section 3: Connected Platforms & Visibility */}
            <section className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Platforms &amp; Visibility</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Connect your coding handles and control public portfolio indexing.
                </p>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="set-lc">LeetCode Username</FieldLabel>
                    <Input
                      id="set-lc"
                      value={leetcodeUsername}
                      onChange={e => {
                        clearSavedBanner();
                        setLeetcodeUsername(e.target.value);
                      }}
                      placeholder="e.g. ekansh_dev"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="set-gh">GitHub Username</FieldLabel>
                    <Input
                      id="set-gh"
                      value={githubUsername}
                      onChange={e => {
                        clearSavedBanner();
                        setGithubUsername(e.target.value);
                      }}
                      placeholder="e.g. ekanshkalra"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border)] cursor-pointer">
                  <div className="flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Public Proof-of-Work Profile
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Expose verified streaks, DSA count, and featured projects at{' '}
                        <span className="font-mono">/u/{handle || 'handle'}</span>.
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={e => {
                      clearSavedBanner();
                      setIsPublic(e.target.checked);
                    }}
                    className="w-4 h-4 accent-[var(--accent)] shrink-0"
                  />
                </label>
              </div>
            </section>

            {/* Section 4: Known Skills */}
            <section className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Known Skills Baseline</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Included in your technical baseline and exported ATS resume summary.
                </p>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          : 'bg-[var(--bg-secondary)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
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

            {/* Section 5: Chrome Extension API Key */}
            <section className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Chrome Extension Key</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Paste this key into the VYORA extension popup to authenticate and sync your YouTube and documentation progress.
                </p>
              </div>

              <div className="lg:col-span-8 flex flex-wrap gap-2 items-center">
                <div className="relative flex-1 min-w-[220px]">
                  <Input
                    type={showApiKey ? 'text' : 'password'}
                    readOnly
                    value={profile?.extension_api_key || ''}
                    aria-label="Extension API Key"
                    className="font-mono text-xs pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(prev => !prev)}
                    aria-label={showApiKey ? 'Hide extension key' : 'Show extension key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={copyApiKey}
                  disabled={!profile?.extension_api_key}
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
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setRotateConfirmOpen(true)}
                  disabled={!profile?.extension_api_key || rotatingKey}
                  className="shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Rotate key
                </Button>
              </div>
            </section>

            <div className="pt-6 flex justify-end">
              <Button type="submit" size="lg" loading={saving}>
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </form>
        )}
      </main>

      <Dialog
        open={rotateConfirmOpen}
        onClose={() => !rotatingKey && setRotateConfirmOpen(false)}
        title="Rotate Chrome Extension Key"
        description="Your previous extension key will stop working immediately. You will need to paste the new key into the Chrome extension popup."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setRotateConfirmOpen(false)}
            disabled={rotatingKey}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" loading={rotatingKey} onClick={rotateExtensionKey}>
            Confirm Rotation
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
