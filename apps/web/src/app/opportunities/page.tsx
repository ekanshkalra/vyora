'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type {
  ApplicationStatus,
  Opportunity,
  PodMemberRow,
  UserApplication
} from '@/types/database';
import { safeExternalUrl } from '@/lib/url';
import { ExternalLink, Users, Plus, Check, Compass, Copy, MapPin, Trash2 } from 'lucide-react';

interface PodSummary {
  id: string;
  name: string;
  college_tag: string;
  invite_code: string;
  members: PodMemberRow[];
}

const APPLICATION_STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'applied', label: 'Applied' },
  { value: 'assessment', label: 'Assessment' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'closed', label: 'Closed' }
];

export default function OpportunitiesAndPodsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, profile, authChecked } = useProfile();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [podsError, setPodsError] = useState<string | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<UserApplication[]>([]);
  const [onlyMyYear, setOnlyMyYear] = useState(true);
  const [catFilter, setCatFilter] = useState('ALL');
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'radar' | 'pods'>('radar');

  // Pods state
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [podName, setPodName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [creatingPod, setCreatingPod] = useState(false);
  const [joiningPod, setJoiningPod] = useState(false);

  const userYear = profile?.current_year || 1;

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  const trackedIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const a of applications) {
      if (a.opportunity_id) map[a.opportunity_id] = true;
    }
    return map;
  }, [applications]);

  const loadData = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;

    setLoading(true);
    setRadarError(null);
    setAppsError(null);
    setPodsError(null);

    try {
      const [
        { data: opps, error: oppsErr },
        { data: apps, error: appsErr },
        { data: memberships, error: memErr }
      ] = await Promise.all([
        supabase.from('opportunities').select('*').eq('is_verified', true).order('created_at', { ascending: false }),
        supabase
          .from('user_applications')
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('pod_members')
          .select('pod_id, study_pods(id, name, college_tag, invite_code)')
          .eq('user_id', userId)
      ]);

      if (oppsErr) {
        setRadarError(oppsErr.message || 'Failed to load verified opportunities.');
      } else {
        setOpportunities((opps || []) as Opportunity[]);
      }

      if (appsErr) {
        setAppsError(appsErr.message || 'Failed to load tracked applications.');
      } else {
        setApplications((apps || []) as UserApplication[]);
      }

      if (memErr) {
        setPodsError(memErr.message || 'Failed to load accountability pods.');
      } else {
        const podMetaList = (memberships || [])
          .map((m: { study_pods: unknown }) => m.study_pods)
          .filter(Boolean) as { id: string; name: string; college_tag: string; invite_code: string }[];

        if (podMetaList.length === 0) {
          setPods([]);
        } else {
          const podIds = podMetaList.map(p => p.id);
          const { data: allMembers, error: allMemErr } = await supabase.rpc('get_pod_members', {
            p_pod_ids: podIds
          });

          if (allMemErr) {
            setPodsError(allMemErr.message || 'Failed to load pod roster.');
          } else {
            const membersByPod: Record<string, PodMemberRow[]> = {};
            for (const row of (allMembers || []) as PodMemberRow[]) {
              if (!membersByPod[row.pod_id]) membersByPod[row.pod_id] = [];
              membersByPod[row.pod_id].push(row);
            }

            setPods(
              podMetaList.map(pod => ({
                ...pod,
                members: membersByPod[pod.id] || []
              }))
            );
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading opportunities.';
      setRadarError(msg);
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, supabase]);

  useEffect(() => {
    if (session?.user?.id) {
      loadData();
    }
  }, [loadData, session?.user?.id]);

  async function trackOpportunity(opp: Opportunity) {
    const userId = session?.user?.id;
    if (!userId || trackedIds[opp.id] || trackingId === opp.id) return;

    setTrackingId(opp.id);
    try {
      const { data: existing } = await supabase
        .from('user_applications')
        .select('*')
        .eq('user_id', userId)
        .eq('opportunity_id', opp.id)
        .maybeSingle();

      if (existing) {
        setApplications(prev =>
          prev.some(a => a.id === existing.id) ? prev : [existing as UserApplication, ...prev]
        );
        return;
      }

      const { data, error } = await supabase
        .from('user_applications')
        .insert({
          user_id: userId,
          opportunity_id: opp.id,
          company: opp.company,
          role_title: opp.role_title,
          status: 'interested'
        })
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not track opportunity', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setApplications(prev => [data as UserApplication, ...prev]);
      }
      toast({ title: `Tracked ${opp.company}`, description: opp.role_title, tone: 'success' });
    } finally {
      setTrackingId(null);
    }
  }

  async function updateApplicationStatus(app: UserApplication, status: ApplicationStatus) {
    setUpdatingAppId(app.id);
    try {
      const { data, error } = await supabase
        .from('user_applications')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', app.id)
        .select()
        .single();

      if (error) {
        toast({ title: 'Status update failed', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setApplications(prev => prev.map(a => (a.id === app.id ? (data as UserApplication) : a)));
        toast({ title: `${app.company} marked as ${status}`, tone: 'success' });
      }
    } finally {
      setUpdatingAppId(null);
    }
  }

  async function untrackApplication(app: UserApplication) {
    setUpdatingAppId(app.id);
    try {
      const { error } = await supabase.from('user_applications').delete().eq('id', app.id);
      if (error) {
        toast({ title: 'Could not remove application', description: error.message, tone: 'error' });
        return;
      }
      setApplications(prev => prev.filter(a => a.id !== app.id));
      toast({ title: `Removed ${app.company} from tracked applications`, tone: 'info' });
    } finally {
      setUpdatingAppId(null);
    }
  }

  async function createPod(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.user?.id || !podName.trim()) return;
    setCreatingPod(true);

    try {
      const { data, error } = await supabase.rpc('create_study_pod', {
        p_name: podName.trim(),
        p_college_tag: profile?.college || ''
      });

      if (error) {
        toast({ title: 'Could not create pod', description: error.message, tone: 'error' });
        return;
      }

      const created = Array.isArray(data) ? data[0] : data;
      setPodName('');
      toast({
        title: `Created ${created?.name || podName.trim()}`,
        description: created?.invite_code ? `Invite code: ${created.invite_code}` : undefined,
        tone: 'success'
      });
      await loadData();
    } finally {
      setCreatingPod(false);
    }
  }

  async function joinPod(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.user?.id || !inviteCode.trim()) return;
    setJoiningPod(true);

    try {
      const { data, error } = await supabase.rpc('join_pod_by_code', {
        p_invite_code: inviteCode.trim().toUpperCase()
      });

      if (error) {
        const msg = error.message.toUpperCase();
        if (msg.includes('POD_NOT_FOUND')) {
          toast({ title: 'Pod not found', description: 'Check the 8-character invite code.', tone: 'error' });
        } else if (msg.includes('POD_FULL')) {
          toast({ title: 'Pod is full', description: 'This study pod has reached its member limit.', tone: 'error' });
        } else {
          toast({ title: 'Could not join pod', description: error.message, tone: 'error' });
        }
        return;
      }

      const joined = Array.isArray(data) ? data[0] : data;
      setInviteCode('');
      if (joined?.already_member) {
        toast({ title: `Already in ${joined.pod_name}`, tone: 'info' });
      } else {
        toast({ title: `Joined ${joined?.pod_name || 'study pod'}`, tone: 'success' });
      }
      await loadData();
    } finally {
      setJoiningPod(false);
    }
  }

  async function copyInvite(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast({ title: `Copied code ${code}`, tone: 'success' });
    } catch {
      toast({ title: 'Copy failed', tone: 'error' });
    }
  }

  const visibleOpps = useMemo(
    () =>
      opportunities.filter(o => {
        if (onlyMyYear && !(o.eligible_years || []).includes(userYear)) return false;
        if (catFilter !== 'ALL' && o.category !== catFilter) return false;
        return true;
      }),
    [catFilter, onlyMyYear, opportunities, userYear]
  );

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Career & Community"
          title="Opportunities & Accountability Pods"
          description="Discover verified internships, NPTEL courses, GSoC programs, and hackathons tailored to your year, alongside private campus study squads."
          actions={
            <SegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'radar', label: 'Opportunity Radar', count: visibleOpps.length },
                { value: 'pods', label: 'Accountability Pods', count: pods.length }
              ]}
            />
          }
        />

        {activeTab === 'radar' ? (
          <section className="space-y-6">
            {radarError && (
              <ErrorBanner title="Could not load opportunities" message={radarError} onRetry={loadData} />
            )}

            {appsError && (
              <ErrorBanner title="Could not load tracked applications" message={appsError} onRetry={loadData} />
            )}

            {applications.length > 0 && (
              <div className="space-y-2.5 pb-6 border-b border-[var(--border)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Tracked Applications</h2>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {applications.length} tracked
                  </span>
                </div>
                <div className="border border-[var(--border)] rounded-xl overflow-hidden bg-secondary/30">
                  <Table>
                    <TableHeader>
                      <tr>
                        <TableHead>Company</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead className="w-44">Status</TableHead>
                        <TableHead className="w-20 text-right">Remove</TableHead>
                      </tr>
                    </TableHeader>
                    <TableBody>
                      {applications.map(app => (
                        <TableRow key={app.id}>
                          <TableCell className="font-medium text-xs text-[var(--text-primary)]">
                            {app.company}
                          </TableCell>
                          <TableCell className="text-xs text-[var(--text-secondary)]">
                            {app.role_title}
                          </TableCell>
                          <TableCell>
                            <Select
                              aria-label={`Application status for ${app.company}`}
                              value={app.status}
                              disabled={updatingAppId === app.id}
                              onChange={e => updateApplicationStatus(app, e.target.value as ApplicationStatus)}
                            >
                              {APPLICATION_STATUSES.map(st => (
                                <option key={st.value} value={st.value}>
                                  {st.label}
                                </option>
                              ))}
                            </Select>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={updatingAppId === app.id}
                              onClick={() => untrackApplication(app)}
                              aria-label={`Untrack ${app.company}`}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-[var(--text-muted)] hover:text-[var(--error)]" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyMyYear}
                      onChange={e => setOnlyMyYear(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Eligible for Year {userYear} only</span>
                  </label>
                  <div className="w-44">
                    <Select
                      aria-label="Filter category"
                      value={catFilter}
                      onChange={e => setCatFilter(e.target.value)}
                    >
                      <option value="ALL">All categories</option>
                      <option value="internship">Internships</option>
                      <option value="nptel">NPTEL Courses</option>
                      <option value="gsoc">GSoC / Open Source</option>
                      <option value="hackathon">Hackathons</option>
                      <option value="fellowship">Fellowships</option>
                    </Select>
                  </div>
                </div>

                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  Showing {visibleOpps.length} of {opportunities.length} verified
                </span>
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3, 4].map(i => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : !radarError && visibleOpps.length === 0 ? (
                <EmptyState
                  icon={Compass}
                  title="No matching opportunities"
                  description="Try unchecking the graduation year filter or switching back to All categories."
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setOnlyMyYear(false);
                        setCatFilter('ALL');
                      }}
                    >
                      Show all verified listings
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {visibleOpps.map(opp => {
                    const isTracked = Boolean(trackedIds[opp.id]);
                    const safeApplyUrl = safeExternalUrl(opp.apply_url);
                    return (
                      <article
                        key={opp.id}
                        className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-secondary/40 px-2 -mx-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={opp.category === 'nptel' ? 'info' : 'accent'}>
                              {opp.category.toUpperCase()}
                            </Badge>
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">{opp.company}</h3>
                            <span className="text-xs text-[var(--text-secondary)]">· {opp.role_title}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> {opp.location}
                            </span>
                            <span className="font-mono tabular-nums">
                              Years {(opp.eligible_years || []).join(', ')}
                            </span>
                            {opp.tags && opp.tags.length > 0 && (
                              <span className="flex flex-wrap gap-1.5">
                                {opp.tags.slice(0, 3).map(t => (
                                  <Badge key={t} variant="neutral">
                                    {t}
                                  </Badge>
                                ))}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {safeApplyUrl ? (
                            <a
                              href={safeApplyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                            >
                              Official Portal <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">URL unavailable</span>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant={isTracked ? 'secondary' : 'primary'}
                            loading={trackingId === opp.id}
                            disabled={isTracked}
                            onClick={() => trackOpportunity(opp)}
                          >
                            {isTracked ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[var(--success)]" /> Tracked
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" /> Track
                              </>
                            )}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            {podsError && (
              <ErrorBanner title="Could not load accountability pods" message={podsError} onRetry={loadData} />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-[var(--border)]">
              <div className="space-y-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Create Study Squad</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Start a 3–5 person accountability pod for your campus or friend group.
                  </p>
                </div>
                <form onSubmit={createPod} className="flex gap-2">
                  <Input
                    value={podName}
                    onChange={e => setPodName(e.target.value)}
                    placeholder="e.g. PIET DSA Grinders"
                  />
                  <Button type="submit" loading={creatingPod} disabled={!podName.trim()}>
                    <Plus className="w-3.5 h-3.5" /> Create
                  </Button>
                </form>
              </div>

              <div className="space-y-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Join Existing Pod</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Enter an 8-character invite code shared by a squad leader.
                  </p>
                </div>
                <form onSubmit={joinPod} className="flex gap-2">
                  <Input
                    value={inviteCode}
                    onChange={e => setInviteCode(e.target.value)}
                    placeholder="8-CHAR CODE"
                    className="uppercase font-mono"
                  />
                  <Button type="submit" variant="secondary" loading={joiningPod} disabled={!inviteCode.trim()}>
                    Join Pod
                  </Button>
                </form>
              </div>
            </div>

            {pods.length === 0 ? (
              <EmptyState
                icon={Users}
                title="You are not in an accountability pod yet"
                description="Create a squad or join with an invite code above to compare daily streaks and focus hours."
              />
            ) : (
              <div className="space-y-6">
                {pods.map(pod => (
                  <section key={pod.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{pod.name}</h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          {pod.members.length} {pod.members.length === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => copyInvite(pod.invite_code)}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span className="font-mono">{pod.invite_code}</span>
                      </Button>
                    </div>

                    <div className="border border-[var(--border)] rounded-xl overflow-hidden bg-secondary/30">
                      <Table>
                        <TableHeader>
                          <tr>
                            <TableHead>Rank</TableHead>
                            <TableHead>Member</TableHead>
                            <TableHead className="text-right">Streak</TableHead>
                            <TableHead className="text-right">Focus Hours</TableHead>
                          </tr>
                        </TableHeader>
                        <TableBody>
                          {[...pod.members]
                            .sort((a, b) => b.streak_days - a.streak_days)
                            .map((m, idx) => {
                              const displayName =
                                m.full_name?.trim() && m.full_name !== 'Private member'
                                  ? m.full_name
                                  : m.handle && m.handle !== 'private'
                                    ? `@${m.handle}`
                                    : 'Private member';
                              return (
                                <TableRow key={`${pod.id}-${m.user_id || idx}`}>
                                  <TableCell className="font-mono text-xs text-[var(--text-muted)]">#{idx + 1}</TableCell>
                                  <TableCell className="text-xs font-medium">
                                    {displayName}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs tabular-nums">
                                    <Badge variant="warning">{m.streak_days}d</Badge>
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                                    {(m.total_study_minutes / 60).toFixed(1)}h
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                        </TableBody>
                      </Table>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
