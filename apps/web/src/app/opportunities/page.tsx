'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { EmptyState } from '@/components/ui/EmptyState';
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
  const supabase = useMemo(() => createClient(), []);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [userYear, setUserYear] = useState<number>(1);
  const [onlyMyYear, setOnlyMyYear] = useState(true);
  const [catFilter, setCatFilter] = useState('ALL');
  const [trackedIds, setTrackedIds] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'radar' | 'pods'>('radar');

  // Pods state
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [podName, setPodName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [creatingPod, setCreatingPod] = useState(false);
  const [joiningPod, setJoiningPod] = useState(false);

  async function refreshPodsAndOpps() {
    const { data: { user } } = await supabase.auth.getUser();
    const [{ data: opps }, { data: prof }, { data: apps }] = await Promise.all([
      supabase.from('opportunities').select('*').eq('is_verified', true).order('created_at', { ascending: false }),
      user
        ? supabase.from('profiles').select('current_year, college').eq('id', user.id).single()
        : Promise.resolve({ data: null }),
      user
        ? supabase.from('user_applications').select('opportunity_id').eq('user_id', user.id)
        : Promise.resolve({ data: [] })
    ]);
    setOpportunities((opps || []) as Opportunity[]);
    if (prof?.current_year) setUserYear(prof.current_year);
    const tMap: Record<string, boolean> = {};
    (apps || []).forEach((a: { opportunity_id: string | null }) => {
      if (a.opportunity_id) tMap[a.opportunity_id] = true;
    });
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
    setLoading(false);
  }

  useEffect(() => {
    refreshPodsAndOpps();
  }, []);

  async function trackOpportunity(opp: Opportunity) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('user_applications').insert({
      user_id: user.id,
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
  }

  async function createPod(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !podName.trim()) return;
    setCreatingPod(true);

    const { data: pod, error } = await supabase
      .from('study_pods')
      .insert({
        name: podName.trim(),
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      setCreatingPod(false);
      toast({ title: 'Could not create pod', description: error.message, tone: 'error' });
      return;
    }

    if (pod) {
      await supabase.from('pod_members').insert({ pod_id: pod.id, user_id: user.id, role: 'leader' });
      setPodName('');
      toast({ title: `Created ${pod.name}`, description: `Invite code: ${pod.invite_code}`, tone: 'success' });
      await refreshPodsAndOpps();
    }
    setCreatingPod(false);
  }

  async function joinPod(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !inviteCode.trim()) return;
    setJoiningPod(true);

    const { data: pod } = await supabase
      .from('study_pods')
      .select('id, name')
      .eq('invite_code', inviteCode.trim().toUpperCase())
      .single();

    if (!pod) {
      setJoiningPod(false);
      toast({ title: 'Pod not found', description: 'Check the 8-character invite code.', tone: 'error' });
      return;
    }

    const { error } = await supabase.from('pod_members').insert({
      pod_id: pod.id,
      user_id: user.id,
      role: 'member'
    });

    setJoiningPod(false);
    if (error) {
      toast({ title: 'Could not join pod', description: error.message, tone: 'error' });
      return;
    }

    setInviteCode('');
    toast({ title: `Joined ${pod.name}`, tone: 'success' });
    await refreshPodsAndOpps();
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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <Card key={i} className="p-5 space-y-3">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-5 w-44" />
                    <Skeleton className="h-10 w-full" />
                  </Card>
                ))}
              </div>
            ) : visibleOpps.length === 0 ? (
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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleOpps.map(opp => {
                  const isTracked = Boolean(trackedIds[opp.id]);
                  return (
                    <Card key={opp.id} interactive className="p-5 flex flex-col justify-between gap-4 h-full">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={opp.category === 'nptel' ? 'info' : 'accent'}>
                            {opp.category.toUpperCase()}
                          </Badge>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                            Years {(opp.eligible_years || []).join(', ')}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{opp.company}</h3>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                            {opp.role_title}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opp.location}</span>
                        </div>

                        {opp.tags && opp.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {opp.tags.slice(0, 4).map(t => (
                              <Badge key={t} variant="neutral">
                                {t}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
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
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="p-5 space-y-3">
                <CardHeader>
                  <div>
                    <CardTitle>Create Study Squad</CardTitle>
                    <CardDescription>Start a 3–5 person accountability pod for your campus or friend group</CardDescription>
                  </div>
                </CardHeader>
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
              </Card>

              <Card className="p-5 space-y-3">
                <CardHeader>
                  <div>
                    <CardTitle>Join Existing Pod</CardTitle>
                    <CardDescription>Enter an 8-character invite code shared by a squad leader</CardDescription>
                  </div>
                </CardHeader>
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
              </Card>
            </div>

            {pods.length === 0 ? (
              <EmptyState
                icon={Users}
                title="You are not in an accountability pod yet"
                description="Create a squad or join with an invite code above to compare daily streaks and focus hours."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {pods.map(pod => (
                  <Card key={pod.id} className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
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

                    <Table>
                      <TableHeader>
                        <tr>
                          <TableHead>Rank</TableHead>
                          <TableHead>Member</TableHead>
                          <TableHead className="text-right">Streak</TableHead>
                          <TableHead className="text-right">Focus</TableHead>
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
                  </Card>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
