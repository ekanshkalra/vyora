'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { Dropdown } from '@/components/ui/Dropdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type { Roadmap, RoadmapNode, NodeStatus, ResourceItem } from '@/types/database';
import {
  GitFork,
  CheckCircle2,
  Circle,
  FastForward,
  Clock,
  Search,
  ArrowUpRight,
  ChevronDown,
  Map as MapIcon
} from 'lucide-react';

const STATUS_META: Record<
  NodeStatus,
  { label: string; badge: 'success' | 'accent' | 'neutral' | 'info' }
> = {
  completed: { label: 'Completed', badge: 'success' },
  in_progress: { label: 'In progress', badge: 'accent' },
  skipped: { label: 'Auto-skipped', badge: 'info' },
  not_started: { label: 'Upcoming', badge: 'neutral' }
};

export default function RoadmapsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [nodes, setNodes] = useState<RoadmapNode[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, NodeStatus>>({});
  const [resourceBySlug, setResourceBySlug] = useState<Record<string, ResourceItem>>({});
  const [forking, setForking] = useState(false);

  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const [{ data: rms }, { data: resList }] = await Promise.all([
        supabase.from('roadmaps').select('*').order('is_official', { ascending: false }),
        supabase.from('resources').select('id, slug, title, url, resource_type').not('slug', 'is', null)
      ]);
      if (!active) return;

      const rMap: Record<string, ResourceItem> = {};
      ((resList || []) as ResourceItem[]).forEach(r => {
        if (r.slug) rMap[r.slug] = r;
      });
      setResourceBySlug(rMap);

      if (rms && rms.length > 0) {
        setRoadmaps(rms as Roadmap[]);
        setSelectedId(rms[0].id);
      } else {
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;

    async function loadNodes() {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      const [{ data: ns }, { data: prog }] = await Promise.all([
        supabase
          .from('roadmap_nodes')
          .select('*')
          .eq('roadmap_id', selectedId)
          .order('month_index')
          .order('sort_order'),
        user
          ? supabase
              .from('user_roadmap_progress')
              .select('node_id, status')
              .eq('user_id', user.id)
              .eq('roadmap_id', selectedId)
          : Promise.resolve({ data: [] })
      ]);
      if (!active) return;

      setNodes((ns || []) as RoadmapNode[]);
      const map: Record<string, NodeStatus> = {};
      (prog || []).forEach((p: { node_id: string; status: NodeStatus }) => {
        map[p.node_id] = p.status;
      });
      setStatusMap(map);
      setPhaseFilter('ALL');
      setLoading(false);
    }

    loadNodes();
    return () => {
      active = false;
    };
  }, [selectedId, supabase]);

  async function setNodeStatus(node: RoadmapNode, next: NodeStatus) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setStatusMap(prev => ({ ...prev, [node.id]: next }));
    const { error } = await supabase.from('user_roadmap_progress').upsert(
      {
        user_id: user.id,
        roadmap_id: node.roadmap_id,
        node_id: node.id,
        status: next,
        completed_at: next === 'completed' ? new Date().toISOString() : null
      },
      { onConflict: 'user_id,node_id' }
    );
    if (error) {
      toast({ title: 'Could not update milestone', description: error.message, tone: 'error' });
    }
  }

  async function toggleNode(node: RoadmapNode) {
    const cur = statusMap[node.id] || 'not_started';
    const next: NodeStatus = cur === 'completed' ? 'not_started' : 'completed';
    await setNodeStatus(node, next);
  }

  async function forkSelectedRoadmap() {
    const current = roadmaps.find(r => r.id === selectedId);
    const { data: { user } } = await supabase.auth.getUser();
    if (!current || !user) return;
    setForking(true);
    const slug = `${current.slug}-fork-${Date.now().toString(36)}`;
    const { data: forked, error } = await supabase
      .from('roadmaps')
      .insert({
        owner_id: user.id,
        parent_roadmap_id: current.id,
        slug,
        title: `${current.title} (My Fork)`,
        description: current.description,
        track: current.track,
        is_official: false,
        is_public: true
      })
      .select()
      .single();

    if (error) {
      toast({ title: 'Fork failed', description: error.message, tone: 'error' });
      setForking(false);
      return;
    }

    if (forked && nodes.length > 0) {
      await supabase.from('roadmap_nodes').insert(
        nodes.map(n => ({
          roadmap_id: forked.id,
          month_index: n.month_index,
          phase: n.phase,
          title: n.title,
          description: n.description,
          skill_tag: n.skill_tag,
          est_hours: n.est_hours,
          sort_order: n.sort_order,
          linked_resource_slugs: n.linked_resource_slugs
        }))
      );
      setRoadmaps(prev => [forked as Roadmap, ...prev]);
      setSelectedId(forked.id);
      toast({ title: 'Roadmap forked to your account', tone: 'success' });
    }
    setForking(false);
  }

  const phases = useMemo(() => Array.from(new Set(nodes.map(n => n.phase))), [nodes]);

  const completedCount = nodes.filter(
    n => statusMap[n.id] === 'completed' || statusMap[n.id] === 'skipped'
  ).length;
  const inProgressCount = nodes.filter(n => statusMap[n.id] === 'in_progress').length;
  const skippedCount = nodes.filter(n => statusMap[n.id] === 'skipped').length;
  const remainingHours = nodes
    .filter(n => statusMap[n.id] !== 'completed' && statusMap[n.id] !== 'skipped')
    .reduce((sum, n) => sum + Number(n.est_hours || 0), 0);
  const pct = nodes.length > 0 ? Math.round((completedCount / nodes.length) * 100) : 0;

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter(n => {
      if (phaseFilter !== 'ALL' && n.phase !== phaseFilter) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [nodes, phaseFilter, search]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<number, RoadmapNode[]>();
    for (const node of visibleNodes) {
      const list = map.get(node.month_index) || [];
      list.push(node);
      map.set(node.month_index, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [visibleNodes]);

  const selectedRoadmap = roadmaps.find(r => r.id === selectedId);

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Curriculum Journey"
          title="Dynamic & Forkable Roadmaps"
          description={
            selectedRoadmap?.description ||
            'Check off milestones, skip mastered foundations, or fork a community track to customize your pace.'
          }
          actions={
            <>
              <div className="w-64 max-w-full">
                <Select
                  aria-label="Select roadmap"
                  value={selectedId}
                  onChange={e => setSelectedId(e.target.value)}
                >
                  {roadmaps.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.is_official ? '★ ' : ''}
                      {r.title}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="button" loading={forking} onClick={forkSelectedRoadmap} disabled={!selectedId}>
                <GitFork className="w-3.5 h-3.5" />
                {forking ? 'Forking...' : 'Fork Roadmap'}
              </Button>
            </>
          }
        />

        {/* Progress Overview */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-[var(--text-secondary)]">Overall Track Progress</div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                  {pct}%
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {completedCount} of {nodes.length} milestones complete
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="success">{completedCount - skippedCount} completed</Badge>
              <Badge variant="accent">{inProgressCount} in progress</Badge>
              <Badge variant="info">{skippedCount} skipped</Badge>
              <Badge variant="neutral">
                <Clock className="w-3 h-3" /> {remainingHours.toFixed(0)}h remaining
              </Badge>
            </div>
          </div>

          <ProgressBar value={pct} tone="accent" height="md" />
        </Card>

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SegmentedTabs
            value={phaseFilter}
            onChange={setPhaseFilter}
            options={[
              { value: 'ALL', label: 'All Phases', count: nodes.length },
              ...phases.map(ph => ({
                value: ph,
                label: ph,
                count: nodes.filter(n => n.phase === ph).length
              }))
            ]}
          />

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filter topics..."
              className="pl-8"
            />
          </div>
        </div>

        {/* Chronological Timeline */}
        {loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map(i => (
              <Card key={i} className="p-5 space-y-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-20 w-full" />
              </Card>
            ))}
          </div>
        ) : groupedByMonth.length === 0 ? (
          <EmptyState
            icon={MapIcon}
            title="No milestones match this filter"
            description="Clear your search query or switch back to All Phases to view the full roadmap."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPhaseFilter('ALL');
                  setSearch('');
                }}
              >
                Reset filters
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {groupedByMonth.map(([monthIndex, monthNodes]) => {
              const monthDone = monthNodes.filter(
                n => statusMap[n.id] === 'completed' || statusMap[n.id] === 'skipped'
              ).length;
              const monthHours = monthNodes.reduce((s, n) => s + Number(n.est_hours || 0), 0);
              const monthPhase = monthNodes[0]?.phase;

              return (
                <section key={monthIndex} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-primary)]">
                        Month {monthIndex}
                      </span>
                      <span className="text-sm font-medium text-[var(--text-secondary)]">{monthPhase}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                      <span>
                        {monthDone}/{monthNodes.length} done
                      </span>
                      <span>{monthHours.toFixed(0)}h est.</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {monthNodes.map(node => {
                      const st: NodeStatus = statusMap[node.id] || 'not_started';
                      const meta = STATUS_META[st];
                      const isDone = st === 'completed' || st === 'skipped';

                      return (
                        <Card
                          key={node.id}
                          elevated={st === 'in_progress'}
                          interactive
                          className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                            st === 'in_progress' ? 'border-[var(--accent-border)]' : ''
                          }`}
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleNode(node)}
                              aria-label={`Toggle completion for ${node.title}`}
                              className="vyora-press mt-0.5 shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                            >
                              {st === 'completed' ? (
                                <CheckCircle2 className="w-5 h-5 text-[var(--success)]" />
                              ) : st === 'skipped' ? (
                                <FastForward className="w-5 h-5 text-[var(--accent-secondary)]" />
                              ) : st === 'in_progress' ? (
                                <Circle className="w-5 h-5 text-[var(--accent)] fill-[var(--accent-soft)]" />
                              ) : (
                                <Circle className="w-5 h-5 text-[var(--text-muted)] hover:text-[var(--text-primary)]" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3
                                  className={`text-sm font-semibold ${
                                    isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                                  }`}
                                >
                                  {node.title}
                                </h3>
                                <Badge variant={meta.badge}>{meta.label}</Badge>
                              </div>

                              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                {node.description}
                              </p>

                              {node.linked_resource_slugs && node.linked_resource_slugs.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                  {node.linked_resource_slugs.map(slug => {
                                    const res = resourceBySlug[slug];
                                    if (!res) return null;
                                    return (
                                      <a
                                        key={slug}
                                        href={res.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                                      >
                                        <span>{res.title}</span>
                                        <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)]" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pl-8 sm:pl-0">
                            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                              {node.est_hours}h
                            </span>

                            <Dropdown
                              trigger={
                                <button
                                  type="button"
                                  className="vyora-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  Status <ChevronDown className="w-3 h-3" />
                                </button>
                              }
                            >
                              {close => (
                                <div className="space-y-0.5 text-xs">
                                  {(['not_started', 'in_progress', 'completed', 'skipped'] as NodeStatus[]).map(
                                    opt => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => {
                                          setNodeStatus(node, opt);
                                          close();
                                        }}
                                        className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors ${
                                          st === opt
                                            ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] font-medium'
                                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                                        }`}
                                      >
                                        {STATUS_META[opt].label}
                                      </button>
                                    )
                                  )}
                                </div>
                              )}
                            </Dropdown>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
