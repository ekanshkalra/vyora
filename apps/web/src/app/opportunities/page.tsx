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
import type { Opportunity } from '@/types/database';
import { ExternalLink, Users, Plus, Check, Compass, Copy, MapPin } from 'lucide-react';

interface PodSummary {
  id: string;
  name: string;
  college_tag: string;
  invite_code: string;
  members: { full_name: string; handle: string; streak_days: number; total_study_minutes: number }[];
}

export default function OpportunitiesAndPodsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, profile, authChecked } = useProfile();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [onlyMyYear, setOnlyMyYear] = useState(true);
  const [catFilter, setCatFilter] = useState('ALL');
  const [trackedIds, setTrackedIds] = useState<Record<string, boolean>>({});
  const [trackingId, setTrackingId] = useState<string | null>(null);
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

  const loadData = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;

    setLoading(true);
    setLoadError(null);

    try {
      const [
        { data: opps, error: oppsErr },
        { data: apps, error: appsErr },
        { data: memberships, error: memErr }
      ] = await Promise.all([
        supabase.from('opportunities').select('*').eq('is_verified', true).order('created_at', { ascending: false }),
        supabase.from('user_applications').select('opportunity_id').eq('user_id', userId),
        supabase
          .from('pod_members')
          .select('pod_id, study_pods(id, name, college_tag, invite_code)')
          .eq('user_id', userId)
      ]);

      const firstErr = oppsErr || appsErr || memErr;
      if (firstErr) {
        setLoadError(firstErr.message || 'Failed to load opportunities and pods.');
        return;
      }

      setOpportunities((opps || []) as Opportunity[]);
      const tMap: Record<string, boolean> = {};
      (apps || []).forEach((a: { opportunity_id: string | null }) => {
        if (a.opportunity_id) tMap[a.opportunity_id] = true;
      });
      setTrackedIds(tMap);

      // Single batched pod_members query instead of N+1 sequential queries (BUG-06 fix)
      const podMetaList = (memberships || [])
        .map((m: any) => m.study_pods)
        .filter(Boolean) as { id: string; name: string; college_tag: string; invite_code: string }[];

      if (podMetaList.length === 0) {
        setPods([]);
      } else {
        const podIds = podMetaList.map(p => p.id);
        const { data: allMembers, error: allMemErr } = await supabase
          .from('pod_members')
          .select('pod_id, profiles(full_name, handle, streak_days, total_study_minutes)')
          .in('pod_id', podIds);

        if (allMemErr) {
          setLoadError(allMemErr.message);
          return;
        }

        const membersByPod: Record<string, PodSummary['members']> = {};
        for (const row of (allMembers || []) as any[]) {
          if (!row.profiles) continue;
          if (!membersByPod[row.pod_id]) membersByPod[row.pod_id] = [];
          membersByPod[row.pod_id].push(row.profiles);
        }

        setPods(
          podMetaList.map(pod => ({
            ...pod,
            members: membersByPod[pod.id] || []
          }))
        );
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading opportunities.');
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
        .select('id')
        .eq('user_id', userId)
        .eq('opportunity_id', opp.id)
        .maybeSingle();

      if (existing) {
        setTrackedIds(prev => ({ ...prev, [opp.id]: true }));
        return;
      }

      const { error } = await supabase.from('user_applications').insert({
        user_id: userId,
        opportunity_id: opp.id,
        company: opp.company,
        role_title: opp.role_title,
        status: 'interested'
      });

      if (error) {
        toast({ title: 'Could not track opportunity', description: error.message, tone: 'error' });
        return;
      }

      setTrackedIds(prev => ({ ...prev, [opp.id]: true }));
      toast({ title: `Tracked ${opp.company}`, description: opp.role_title, tone: 'success' });
    } finally {
      setTrackingId(null);
    }
  }

  async function createPod(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    if (!userId || !podName.trim()) return;
    setCreatingPod(true);

    try {
      const { data: pod, error } = await supabase
        .from('study_pods')
        .insert({
          name: podName.trim(),
          created_by: userId
        })
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not create pod', description: error.message, tone: 'error' });
        return;
      }

      if (pod) {
        const { error: memErr } = await supabase
          .from('pod_members')
          .insert({ pod_id: pod.id, user_id: userId, role: 'leader' });
        if (memErr) {
          toast({ title: 'Pod created, failed to join as leader', description: memErr.message, tone: 'error' });
          return;
        }
        setPodName('');
        toast({ title: `Created ${pod.name}`, description: `Invite code: ${pod.invite_code}`, tone: 'success' });
        await loadData();
      }
    } finally {
      setCreatingPod(false);
    }
  }

  async function joinPod(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    if (!userId || !inviteCode.trim()) return;
    setJoiningPod(true);

    try {
      const { data: pod, error: findErr } = await supabase
        .from('study_pods')
        .select('id, name')
        .eq('invite_code', inviteCode.trim().toUpperCase())
        .maybeSingle();

      if (findErr) {
        toast({ title: 'Lookup failed', description: findErr.message, tone: 'error' });
        return;
      }

      if (!pod) {
        toast({ title: 'Pod not found', description: 'Check the 8-character invite code.', tone: 'error' });
        return;
      }

      const { error } = await supabase.from('pod_members').insert({
        pod_id: pod.id,
        user_id: userId,
        role: 'member'
      });

      if (error) {
        if (error.code === '23505') {
          toast({ title: `Already in ${pod.name}`, tone: 'info' });
        } else {
          toast({ title: 'Could not join pod', description: error.message, tone: 'error' });
        }
        return;
      }

      setInviteCode('');
      toast({ title: `Joined ${pod.name}`, tone: 'success' });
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

        {loadError && (
          <ErrorBanner title="Could not load opportunities & pods" message={loadError} onRetry={loadData} />
        )}

        {activeTab === 'radar' ? (
          <section className="space-y-4">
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
            ) : !loadError && visibleOpps.length === 0 ? (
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
                  return (
                    <article
                      key={opp.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--bg-secondary)]/40 px-2 -mx-2 rounded-lg transition-colors"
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
                        <a
                          href={opp.apply_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                        >
                          Official Portal <ExternalLink className="w-3.5 h-3.5" />
                        </a>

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
          </section>
        ) : (
          <section className="space-y-6">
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

                    <div className="border border-[var(--border)] rounded-xl overflow-hidden bg-[var(--bg-secondary)]/30">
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
                            .map((m, idx) => (
                              <TableRow key={m.handle}>
                                <TableCell className="font-mono text-xs text-[var(--text-muted)]">#{idx + 1}</TableCell>
                                <TableCell className="text-xs font-medium">
                                  {m.full_name || `@${m.handle}`}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums">
                                  <Badge variant="warning">{m.streak_days}d</Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                                  {(m.total_study_minutes / 60).toFixed(1)}h
                                </TableCell>
                              </TableRow>
                            ))}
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
