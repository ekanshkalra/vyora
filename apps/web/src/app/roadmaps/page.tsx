'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/ProfileProvider';
import { Navbar } from '@/components/Navbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { FieldLabel, Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { Dropdown } from '@/components/ui/Dropdown';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { safeExternalUrl } from '@/lib/url';
import type { Roadmap, RoadmapNode, NodeStatus, ResourceItem } from '@/types/database';
import {
  GitFork,
  CheckCircle2,
  Circle,
  FastForward,
  Search,
  ArrowUpRight,
  ChevronDown,
  Map as MapIcon,
  Pencil,
  Trash2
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
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, authChecked } = useProfile();
  const { toast } = useToast();

  const [loadingList, setLoadingList] = useState(true);
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [nodes, setNodes] = useState<RoadmapNode[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, NodeStatus>>({});
  const [resourceBySlug, setResourceBySlug] = useState<Record<string, ResourceItem>>({});
  const [forking, setForking] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingFork, setDeletingFork] = useState(false);
  const prevSelectedIdRef = useRef<string>('');

  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  const loadCatalog = useCallback(async () => {
    setLoadingList(true);
    setLoadError(null);
    try {
      const [{ data: rms, error: rmErr }, { data: resList, error: resErr }] = await Promise.all([
        supabase.from('roadmaps').select('*').order('is_official', { ascending: false }),
        supabase.from('resources').select('id, slug, title, url, resource_type').not('slug', 'is', null)
      ]);

      if (rmErr || resErr) {
        setLoadError((rmErr || resErr)?.message || 'Failed to load roadmaps.');
        setLoadingList(false);
        return;
      }

      const rMap: Record<string, ResourceItem> = {};
      ((resList || []) as ResourceItem[]).forEach(r => {
        if (r.slug) rMap[r.slug] = r;
      });
      setResourceBySlug(rMap);

      const list = (rms || []) as Roadmap[];
      setRoadmaps(list);
      if (list.length > 0) {
        setSelectedId(prev => prev || list[0].id);
      } else {
        setLoadingNodes(false);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading roadmaps.');
    } finally {
      setLoadingList(false);
    }
  }, [supabase]);

  useEffect(() => {
    if (authChecked && session?.user) {
      loadCatalog();
    }
  }, [authChecked, loadCatalog, session?.user]);

  const loadNodes = useCallback(async () => {
    if (!selectedId) return;
    setLoadingNodes(true);
    setLoadError(null);
    const userId = session?.user?.id;

    try {
      const [{ data: ns, error: nodesErr }, { data: prog, error: progErr }] = await Promise.all([
        supabase
          .from('roadmap_nodes')
          .select('*')
          .eq('roadmap_id', selectedId)
          .order('month_index')
          .order('sort_order'),
        userId
          ? supabase
              .from('user_roadmap_progress')
              .select('node_id, status')
              .eq('user_id', userId)
              .eq('roadmap_id', selectedId)
          : Promise.resolve({ data: [], error: null })
      ]);

      if (nodesErr || progErr) {
        setLoadError((nodesErr || progErr)?.message || 'Failed to load roadmap milestones.');
        setLoadingNodes(false);
        return;
      }

      setNodes((ns || []) as RoadmapNode[]);
      const map: Record<string, NodeStatus> = {};
      (prog || []).forEach((p: { node_id: string; status: NodeStatus }) => {
        map[p.node_id] = p.status;
      });
      setStatusMap(map);
      if (prevSelectedIdRef.current !== selectedId) {
        prevSelectedIdRef.current = selectedId;
        setPhaseFilter('ALL');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading milestones.');
    } finally {
      setLoadingNodes(false);
    }
  }, [selectedId, session?.user?.id, supabase]);

  useEffect(() => {
    if (selectedId) {
      loadNodes();
    }
  }, [loadNodes, selectedId]);

  async function setNodeStatus(node: RoadmapNode, next: NodeStatus) {
    const userId = session?.user?.id;
    if (!userId) return;
    const prev = statusMap[node.id] || 'not_started';
    setStatusMap(curr => ({ ...curr, [node.id]: next }));
    const { error } = await supabase.from('user_roadmap_progress').upsert(
      {
        user_id: userId,
        roadmap_id: node.roadmap_id,
        node_id: node.id,
        status: next,
        completed_at: next === 'completed' ? new Date().toISOString() : null
      },
      { onConflict: 'user_id,node_id' }
    );
    if (error) {
      setStatusMap(curr => ({ ...curr, [node.id]: prev }));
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
    const userId = session?.user?.id;
    if (!current || !userId) return;
    setForking(true);
    try {
      const slug = `${current.slug}-fork-${Date.now().toString(36)}`;
      const { data: forked, error } = await supabase
        .from('roadmaps')
        .insert({
          owner_id: userId,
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
        return;
      }

      if (forked) {
        if (nodes.length > 0) {
          const { error: nodesInsertErr } = await supabase.from('roadmap_nodes').insert(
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
          if (nodesInsertErr) {
            toast({ title: 'Fork created, milestones failed', description: nodesInsertErr.message, tone: 'error' });
            return;
          }
        }

        // Only update forks_count when RLS allows it (user owns source non-official fork);
        // 004_security_and_pods.sql does not expose a cross-user forks_count increment RPC.
        let updatedForkCount = current.forks_count;
        if (current.owner_id === userId && !current.is_official) {
          const nextForkCount = (current.forks_count || 0) + 1;
          const { error: countErr } = await supabase
            .from('roadmaps')
            .update({ forks_count: nextForkCount })
            .eq('id', current.id)
            .eq('owner_id', userId);
          if (!countErr) {
            updatedForkCount = nextForkCount;
          }
        }

        setRoadmaps(prev => [
          forked as Roadmap,
          ...prev.map(r => (r.id === current.id ? { ...r, forks_count: updatedForkCount } : r))
        ]);
        setSelectedId(forked.id);
        toast({ title: 'Roadmap forked to your account', tone: 'success' });
      }
    } finally {
      setForking(false);
    }
  }

  async function renameSelectedFork(e: React.FormEvent) {
    e.preventDefault();
    const userId = session?.user?.id;
    const current = roadmaps.find(r => r.id === selectedId);
    const trimmed = renameTitle.trim();
    if (!userId || !current || current.is_official || current.owner_id !== userId || !trimmed) return;

    setRenaming(true);
    try {
      const { data, error } = await supabase
        .from('roadmaps')
        .update({ title: trimmed })
        .eq('id', current.id)
        .eq('owner_id', userId)
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not rename roadmap', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setRoadmaps(prev => prev.map(r => (r.id === current.id ? (data as Roadmap) : r)));
      }
      setRenameOpen(false);
      toast({ title: 'Roadmap renamed', tone: 'success' });
    } finally {
      setRenaming(false);
    }
  }

  async function deleteSelectedFork() {
    const userId = session?.user?.id;
    const current = roadmaps.find(r => r.id === selectedId);
    if (!userId || !current || current.is_official || current.owner_id !== userId) return;

    setDeletingFork(true);
    try {
      const { error } = await supabase
        .from('roadmaps')
        .delete()
        .eq('id', current.id)
        .eq('owner_id', userId);

      if (error) {
        toast({ title: 'Could not delete fork', description: error.message, tone: 'error' });
        return;
      }

      const remaining = roadmaps.filter(r => r.id !== current.id);
      setRoadmaps(remaining);
      setSelectedId(remaining[0]?.id || '');
      if (remaining.length === 0) {
        setNodes([]);
        setStatusMap({});
      }
      setDeleteConfirmOpen(false);
      toast({ title: `Deleted ${current.title}`, tone: 'info' });
    } finally {
      setDeletingFork(false);
    }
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
  const canManageSelectedFork = Boolean(
    selectedRoadmap && session?.user?.id && selectedRoadmap.owner_id === session.user.id && !selectedRoadmap.is_official
  );
  const isLoading = loadingList || loadingNodes;

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Curriculum Timeline"
          title="Dynamic & Forkable Roadmaps"
          description={
            selectedRoadmap?.description ||
            'Check off milestones, skip mastered foundations, or fork any community track to customize your pace.'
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
              {canManageSelectedFork && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setRenameTitle(selectedRoadmap?.title || '');
                      setRenameOpen(true);
                    }}
                    aria-label="Rename fork"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Rename
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setDeleteConfirmOpen(true)}
                    aria-label="Delete fork"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </Button>
                </>
              )}
            </>
          }
        />

        {loadError && (
          <ErrorBanner
            title="Could not load roadmap data"
            message={loadError}
            onRetry={() => {
              if (roadmaps.length === 0) loadCatalog();
              else loadNodes();
            }}
          />
        )}

        {/* Compact Progress Strip */}
        <section className="space-y-3 pb-4 border-b border-[var(--border)]">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden">
            <div className="p-3.5 bg-[var(--bg-secondary)]">
              <div className="text-xs text-[var(--text-muted)]">Completion</div>
              <div className="font-mono text-xl font-semibold tabular-nums mt-0.5">{pct}%</div>
            </div>
            <div className="p-3.5 bg-[var(--bg-secondary)]">
              <div className="text-xs text-[var(--text-muted)]">Completed</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[var(--success)] mt-0.5">
                {completedCount - skippedCount}
                <span className="text-xs font-normal text-[var(--text-muted)]"> / {nodes.length}</span>
              </div>
            </div>
            <div className="p-3.5 bg-[var(--bg-secondary)]">
              <div className="text-xs text-[var(--text-muted)]">In Progress / Skipped</div>
              <div className="font-mono text-xl font-semibold tabular-nums mt-0.5">
                {inProgressCount} <span className="text-sm font-normal text-[var(--text-muted)]">· {skippedCount} skip</span>
              </div>
            </div>
            <div className="p-3.5 bg-[var(--bg-secondary)]">
              <div className="text-xs text-[var(--text-muted)]">Est. Remaining</div>
              <div className="font-mono text-xl font-semibold tabular-nums mt-0.5">{remainingHours.toFixed(0)}h</div>
            </div>
          </div>
          <ProgressBar value={pct} tone="accent" height="sm" />
        </section>

        {/* Filter Bar */}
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
              placeholder="Filter milestones..."
              className="pl-8"
            />
          </div>
        </div>

        {/* Editorial Vertical Timeline */}
        {isLoading ? (
          <div className="space-y-4">
            {[0, 1, 2].map(i => (
              <div key={i} className="space-y-2 border-l border-[var(--border)] pl-6 ml-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-16 w-full" />
              </div>
            ))}
          </div>
        ) : !loadError && groupedByMonth.length === 0 ? (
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
          <div className="relative border-l border-[var(--border)] ml-2.5 pl-6 sm:pl-8 space-y-10 pt-2">
            {groupedByMonth.map(([monthIndex, monthNodes]) => {
              const monthDone = monthNodes.filter(
                n => statusMap[n.id] === 'completed' || statusMap[n.id] === 'skipped'
              ).length;
              const monthHours = monthNodes.reduce((s, n) => s + Number(n.est_hours || 0), 0);
              const monthPhase = monthNodes[0]?.phase;
              const monthAllDone = monthDone === monthNodes.length && monthNodes.length > 0;

              return (
                <section key={monthIndex} className="relative space-y-3">
                  {/* Timeline Rail Anchor */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[31px] sm:-left-[39px] top-1 w-3 h-3 rounded-full border-2 ${
                      monthAllDone
                        ? 'bg-[var(--success)] border-[var(--bg-canvas)]'
                        : monthDone > 0
                          ? 'bg-[var(--accent)] border-[var(--bg-canvas)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
                    }`}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                        Month {monthIndex}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">·</span>
                      <span className="text-sm font-medium text-[var(--text-secondary)]">{monthPhase}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                      <span>
                        {monthDone}/{monthNodes.length} done
                      </span>
                      <span>{monthHours.toFixed(0)}h</span>
                    </div>
                  </div>

                  {/* Structured Hairline Milestone Rows (NOT Box Cards) */}
                  <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] bg-secondary/30 rounded-lg">
                    {monthNodes.map(node => {
                      const st: NodeStatus = statusMap[node.id] || 'not_started';
                      const meta = STATUS_META[st];
                      const isDone = st === 'completed' || st === 'skipped';

                      return (
                        <div
                          key={node.id}
                          className={`px-3.5 sm:px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                            st === 'in_progress' ? 'bg-accent/[0.06]' : 'hover:bg-elevated/40'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleNode(node)}
                              aria-label={`Toggle completion for ${node.title}`}
                              className="vyora-press mt-0.5 shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                            >
                              {st === 'completed' ? (
                                <CheckCircle2 className="w-[18px] h-[18px] text-[var(--success)]" />
                              ) : st === 'skipped' ? (
                                <FastForward className="w-[18px] h-[18px] text-[var(--accent-secondary)]" />
                              ) : st === 'in_progress' ? (
                                <Circle className="w-[18px] h-[18px] text-[var(--accent)] fill-[var(--accent-soft)]" />
                              ) : (
                                <Circle className="w-[18px] h-[18px] text-[var(--text-muted)] hover:text-[var(--text-primary)]" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3
                                  className={`text-sm font-medium ${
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
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                                  {node.linked_resource_slugs.map(slug => {
                                    const res = resourceBySlug[slug];
                                    const safeUrl = safeExternalUrl(res?.url);
                                    if (!res || !safeUrl) return null;
                                    return (
                                      <a
                                        key={slug}
                                        href={safeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline"
                                      >
                                        <span>{res.title}</span>
                                        <ArrowUpRight className="w-3 h-3" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-7 sm:pl-0">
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
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <Dialog
        open={renameOpen}
        onClose={() => !renaming && setRenameOpen(false)}
        title="Rename Roadmap Fork"
        description="Update the display title for your personal forked roadmap."
      >
        <form onSubmit={renameSelectedFork} className="space-y-4">
          <div>
            <FieldLabel htmlFor="fork-rename-title">Roadmap Title *</FieldLabel>
            <Input
              id="fork-rename-title"
              required
              value={renameTitle}
              onChange={e => setRenameTitle(e.target.value)}
              placeholder="My Customized Track"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={renaming}
              onClick={() => setRenameOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={renaming} disabled={!renameTitle.trim()}>
              Save Title
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteConfirmOpen}
        onClose={() => !deletingFork && setDeleteConfirmOpen(false)}
        title="Delete Forked Roadmap"
        description={`This permanently removes "${selectedRoadmap?.title || 'this fork'}" and its cloned milestones from your account.`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={deletingFork}
            onClick={() => setDeleteConfirmOpen(false)}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" loading={deletingFork} onClick={deleteSelectedFork}>
            Delete Fork
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
