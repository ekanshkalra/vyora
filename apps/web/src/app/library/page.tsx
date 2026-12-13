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
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import type { ResourceItem, ResourceType, PriorityLevel, UserResourceProgress } from '@/types/database';
import { safeExternalUrl } from '@/lib/url';
import { ExternalLink, Plus, Trash2, Search, BookmarkPlus, Minus, LayoutList, LayoutGrid } from 'lucide-react';

const TYPE_LABEL: Record<ResourceType, string> = {
  youtube: 'YouTube',
  docs: 'Docs',
  course: 'Course',
  practice: 'Practice',
  article: 'Article',
  repo: 'GitHub',
  book: 'Book',
  portal: 'Portal'
};

export default function MyLibraryPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { session, authChecked } = useProfile();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, UserResourceProgress>>({});
  const [shelfFilter, setShelfFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [addOpen, setAddOpen] = useState(false);

  // Add resource form
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [resourceType, setResourceType] = useState<ResourceType>('youtube');
  const [shelf, setShelf] = useState('C++ & DSA');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [totalUnits, setTotalUnits] = useState(20);
  const [unitLabel, setUnitLabel] = useState('videos');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Debounce timers and pending saves per resource ID so drags flush cleanly on unmount
  const commitTimersRef = useRef<Record<string, number>>({});
  const pendingSavesRef = useRef<
    Record<string, { res: ResourceItem; pct: number; prevEntry?: UserResourceProgress }>
  >({});
  const progressMapRef = useRef<Record<string, UserResourceProgress>>({});
  progressMapRef.current = progressMap;
  const commitPctRef = useRef<
    (res: ResourceItem, pct: number, prevEntry?: UserResourceProgress, silentError?: boolean) => Promise<void>
  >(async () => {});

  useEffect(() => {
    if (authChecked && !session?.user) {
      router.replace('/');
    }
  }, [authChecked, router, session?.user]);

  useEffect(() => {
    const timers = commitTimersRef;
    const pending = pendingSavesRef;
    return () => {
      Object.values(timers.current).forEach(t => window.clearTimeout(t));
      timers.current = {};
      const queued = Object.values(pending.current);
      pending.current = {};
      for (const item of queued) {
        void commitPctRef.current(item.res, item.pct, item.prevEntry, true);
      }
    };
  }, []);

  const loadLibrary = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data: res, error: resErr }, { data: prog, error: progErr }] = await Promise.all([
        supabase.from('resources').select('*').order('created_at', { ascending: false }),
        supabase.from('user_resource_progress').select('*').eq('user_id', userId)
      ]);

      if (resErr || progErr) {
        setLoadError((resErr || progErr)?.message || 'Failed to load library.');
        return;
      }

      setResources((res || []) as ResourceItem[]);
      const map: Record<string, UserResourceProgress> = {};
      (prog || []).forEach((p: UserResourceProgress) => {
        map[p.resource_id] = p;
      });
      setProgressMap(map);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Network error loading library.');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, supabase]);

  useEffect(() => {
    if (session?.user?.id) {
      loadLibrary();
    }
  }, [loadLibrary, session?.user?.id]);

  const userId = session?.user?.id || '';

  async function addPersonalResource(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !title.trim() || !url.trim()) return;
    const safeUrl = safeExternalUrl(url.trim());
    if (!safeUrl) {
      toast({ title: 'Invalid URL', description: 'Please enter a valid http:// or https:// URL.', tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('resources')
        .insert({
          owner_id: userId,
          title: title.trim(),
          url: safeUrl,
          category: 'My Library',
          shelf: shelf.trim() || 'General',
          resource_type: resourceType,
          priority,
          total_units: Math.max(1, totalUnits),
          unit_label: unitLabel.trim() || 'items',
          description: description.trim()
        })
        .select()
        .single();

      if (error) {
        toast({ title: 'Could not save resource', description: error.message, tone: 'error' });
        return;
      }

      if (data) {
        setResources(prev => [data as ResourceItem, ...prev]);
        setTitle('');
        setUrl('');
        setDescription('');
        setAddOpen(false);
        toast({ title: 'Added to your library', tone: 'success' });
      }
    } finally {
      setSaving(false);
    }
  }

  async function trackOpen(res: ResourceItem) {
    if (!userId) return;
    const cur = progressMap[res.id];
    const visits = (cur?.visits_count || 0) + 1;
    const pct = cur?.progress_pct && cur.progress_pct > 0 ? cur.progress_pct : 5;
    const completedUnits =
      cur?.progress_pct && cur.progress_pct > 0
        ? cur.completed_units
        : Math.round((pct / 100) * res.total_units);

    const { data, error } = await supabase
      .from('user_resource_progress')
      .upsert(
        {
          user_id: userId,
          resource_id: res.id,
          visits_count: visits,
          progress_pct: pct,
          completed_units: completedUnits,
          last_opened_at: new Date().toISOString()
        },
        { onConflict: 'user_id,resource_id' }
      )
      .select()
      .single();

    if (!error) {
      await supabase.from('resource_history').insert({
        user_id: userId,
        resource_id: res.id,
        action: 'opened',
        progress_pct: pct,
        source: 'web'
      });
      if (data) setProgressMap(prev => ({ ...prev, [res.id]: data as UserResourceProgress }));
    }
  }

  const commitPct = useCallback(
    async (
      res: ResourceItem,
      pct: number,
      prevEntry?: UserResourceProgress,
      silentOnUnmount = false
    ) => {
      if (!userId) return;
      const clamped = Math.max(0, Math.min(100, pct));
      const units = Math.round((clamped / 100) * res.total_units);

      const rollback = () => {
        if (silentOnUnmount) return;
        setProgressMap(prev => {
          const next = { ...prev };
          if (prevEntry) {
            next[res.id] = prevEntry;
          } else {
            delete next[res.id];
          }
          return next;
        });
      };

      try {
        const { data, error } = await supabase
          .from('user_resource_progress')
          .upsert(
            {
              user_id: userId,
              resource_id: res.id,
              progress_pct: clamped,
              completed_units: units,
              last_opened_at: new Date().toISOString()
            },
            { onConflict: 'user_id,resource_id' }
          )
          .select()
          .single();

        if (error) {
          rollback();
          if (!silentOnUnmount) {
            toast({ title: 'Could not save progress', description: error.message, tone: 'error' });
          }
          return;
        }

        await supabase.from('resource_history').insert({
          user_id: userId,
          resource_id: res.id,
          action: clamped === 100 ? 'completed' : 'progress_updated',
          progress_pct: clamped,
          source: 'web'
        });

        if (!silentOnUnmount && data) {
          setProgressMap(prev => ({ ...prev, [res.id]: data as UserResourceProgress }));
          if (clamped === 100) {
            toast({ title: `Completed ${res.title}`, tone: 'success' });
          }
        }
      } catch (err) {
        rollback();
        if (!silentOnUnmount) {
          toast({
            title: 'Could not save progress',
            description: err instanceof Error ? err.message : 'Network error.',
            tone: 'error'
          });
        }
      }
    },
    [supabase, toast, userId]
  );

  commitPctRef.current = commitPct;

  function updatePctOptimistic(res: ResourceItem, nextPct: number, immediateCommit = false) {
    const existing = progressMapRef.current[res.id];
    const currentPct = existing?.progress_pct || 0;
    const clamped = Math.max(0, Math.min(100, nextPct));

    if (clamped === currentPct && !pendingSavesRef.current[res.id]) {
      return;
    }

    const originalPrev = pendingSavesRef.current[res.id]?.prevEntry ?? existing;
    const units = Math.round((clamped / 100) * res.total_units);

    setProgressMap(prev => {
      const cur = prev[res.id];
      return {
        ...prev,
        [res.id]: {
          id: cur?.id || '',
          user_id: userId,
          resource_id: res.id,
          progress_pct: clamped,
          completed_units: units,
          visits_count: cur?.visits_count || 0,
          resume_note: cur?.resume_note || '',
          resume_seconds: cur?.resume_seconds || 0,
          is_pinned: cur?.is_pinned || false,
          last_opened_at: new Date().toISOString()
        }
      };
    });

    if (commitTimersRef.current[res.id]) {
      window.clearTimeout(commitTimersRef.current[res.id]);
      delete commitTimersRef.current[res.id];
    }

    if (immediateCommit) {
      delete pendingSavesRef.current[res.id];
      void commitPct(res, clamped, originalPrev);
    } else {
      pendingSavesRef.current[res.id] = { res, pct: clamped, prevEntry: originalPrev };
      commitTimersRef.current[res.id] = window.setTimeout(() => {
        const queued = pendingSavesRef.current[res.id];
        delete pendingSavesRef.current[res.id];
        delete commitTimersRef.current[res.id];
        if (queued) {
          void commitPctRef.current(queued.res, queued.pct, queued.prevEntry);
        }
      }, 380);
    }
  }

  async function deletePersonal(res: ResourceItem) {
    const { error } = await supabase.from('resources').delete().eq('id', res.id);
    if (error) {
      toast({ title: 'Could not delete resource', description: error.message, tone: 'error' });
      return;
    }
    setResources(prev => prev.filter(r => r.id !== res.id));
    toast({ title: 'Removed from library', tone: 'info' });
  }

  const shelves = useMemo(() => Array.from(new Set(resources.map(r => r.shelf || 'General'))), [resources]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter(r => {
      if (shelfFilter !== 'ALL' && (r.shelf || 'General') !== shelfFilter) return false;
      if (typeFilter !== 'ALL' && r.resource_type !== typeFilter) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, search, shelfFilter, typeFilter]);

  return (
    <div className="vyora-shell-page min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 vyora-enter">
        <PageHeader
          eyebrow="Study Resources"
          title="Resource Library"
          description="Curated documentation, playlists, and personal study links synchronized with your Chrome extension watch bar."
          actions={
            <Button type="button" onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" /> Add Resource
            </Button>
          }
        />

        {loadError && (
          <ErrorBanner title="Could not load resources" message={loadError} onRetry={loadLibrary} />
        )}

        {/* Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0 flex-1 overflow-x-auto pb-1 lg:pb-0">
            <SegmentedTabs
              value={shelfFilter}
              onChange={setShelfFilter}
              options={[
                { value: 'ALL', label: 'All Shelves', count: resources.length },
                ...shelves.map(sh => ({
                  value: sh,
                  label: sh,
                  count: resources.filter(r => (r.shelf || 'General') === sh).length
                }))
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search resources..."
                className="pl-8"
              />
            </div>
            <div className="w-36">
              <Select
                aria-label="Filter resource type"
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
              >
                <option value="ALL">All types</option>
                <option value="youtube">YouTube</option>
                <option value="docs">Docs</option>
                <option value="course">Course</option>
                <option value="practice">Practice</option>
                <option value="article">Article</option>
                <option value="repo">GitHub Repo</option>
                <option value="book">Book</option>
                <option value="portal">Portal</option>
              </Select>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border)]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`p-1.5 rounded-md ${
                  viewMode === 'list'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-md ${
                  viewMode === 'grid'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Structured List (Default) or Clean 2-Col Grid */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : !loadError && visible.length === 0 ? (
          <EmptyState
            icon={BookmarkPlus}
            title="No resources match this filter"
            description="Adjust your shelf, type, or search filters, or add a personal study resource to your library."
            action={
              <Button type="button" onClick={() => setAddOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Add Resource
              </Button>
            }
          />
        ) : viewMode === 'list' ? (
          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {visible.map(res => {
              const p = progressMap[res.id];
              const pct = p?.progress_pct || 0;
              const visits = p?.visits_count || 0;
              const completedUnits = p?.completed_units || 0;

              const safeUrl = safeExternalUrl(res.url);

              return (
                <article
                  key={res.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-secondary/40 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={pct >= 100 ? 'success' : res.resource_type === 'youtube' ? 'accent' : 'neutral'}>
                        {TYPE_LABEL[res.resource_type] || res.resource_type}
                      </Badge>
                      <span className="text-xs text-[var(--text-muted)]">{res.shelf}</span>
                      <span className="text-xs text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                        {visits} {visits === 1 ? 'open' : 'opens'}
                      </span>
                    </div>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackOpen(res)}
                        className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                      >
                        <span className="truncate max-w-2xl">{res.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0" />
                      </a>
                    ) : (
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate max-w-2xl">
                        {res.title}
                      </div>
                    )}

                    <p className="text-xs text-[var(--text-secondary)] line-clamp-1 max-w-2xl">
                      {res.description || 'Open resource to begin tracking progress.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 lg:w-[340px] shrink-0">
                    <div className="flex-1 min-w-[180px] space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                        <span>
                          {completedUnits}/{res.total_units} {res.unit_label}
                        </span>
                        <strong className="text-[var(--text-primary)]">{pct}%</strong>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updatePctOptimistic(res, pct - 5, true)}
                          aria-label="Decrease progress by 5%"
                          className="vyora-press w-6 h-6 rounded border border-[var(--border)] bg-[var(--bg-secondary)] hover:border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={pct}
                          aria-label={`Progress for ${res.title}`}
                          onChange={e => updatePctOptimistic(res, Number(e.target.value), false)}
                          className="vyora-range flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => updatePctOptimistic(res, pct + 5, true)}
                          aria-label="Increase progress by 5%"
                          className="vyora-press w-6 h-6 rounded border border-[var(--border)] bg-[var(--bg-secondary)] hover:border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {res.owner_id === userId && (
                      <button
                        type="button"
                        onClick={() => deletePersonal(res)}
                        aria-label={`Delete ${res.title}`}
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--error)] hover:bg-[var(--error-soft)] transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visible.map(res => {
              const p = progressMap[res.id];
              const pct = p?.progress_pct || 0;
              const visits = p?.visits_count || 0;
              const completedUnits = p?.completed_units || 0;

              const safeUrl = safeExternalUrl(res.url);

              return (
                <article
                  key={res.id}
                  className="p-5 rounded-xl border border-[var(--border)] bg-secondary/50 hover:border-[var(--border-strong)] transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge variant={pct >= 100 ? 'success' : res.resource_type === 'youtube' ? 'accent' : 'neutral'}>
                          {TYPE_LABEL[res.resource_type] || res.resource_type}
                        </Badge>
                        <span className="text-xs text-[var(--text-muted)] truncate">{res.shelf}</span>
                      </div>
                      {res.owner_id === userId && (
                        <button
                          type="button"
                          onClick={() => deletePersonal(res)}
                          aria-label={`Delete ${res.title}`}
                          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--error)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackOpen(res)}
                        className="group block space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] line-clamp-2">
                            {res.title}
                          </h3>
                          <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {res.description || 'Open resource to begin tracking progress.'}
                        </p>
                      </a>
                    ) : (
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                          {res.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {res.description || 'Resource URL unavailable.'}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                      <span>{visits} {visits === 1 ? 'open' : 'opens'}</span>
                      <span>
                        {completedUnits}/{res.total_units} {res.unit_label} · <strong className="text-[var(--text-primary)]">{pct}%</strong>
                      </span>
                    </div>
                    <ProgressBar value={pct} tone={pct >= 100 ? 'success' : 'accent'} height="xs" />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updatePctOptimistic(res, pct - 5, true)}
                        aria-label={`Decrease progress by 5% for ${res.title}`}
                        className="vyora-press w-6 h-6 rounded border border-[var(--border)] bg-[var(--bg-canvas)] flex items-center justify-center text-[var(--text-secondary)]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={pct}
                        aria-label={`Progress for ${res.title}`}
                        onChange={e => updatePctOptimistic(res, Number(e.target.value), false)}
                        className="vyora-range flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => updatePctOptimistic(res, pct + 5, true)}
                        aria-label={`Increase progress by 5% for ${res.title}`}
                        className="vyora-press w-6 h-6 rounded border border-[var(--border)] bg-[var(--bg-canvas)] flex items-center justify-center text-[var(--text-secondary)]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Personal Resource"
        description="Save a playlist, documentation page, course, or book to track alongside curated resources."
      >
        <form onSubmit={addPersonalResource} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="lib-title">Title *</FieldLabel>
              <Input
                id="lib-title"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Playlist or Docs title"
              />
            </div>
            <div>
              <FieldLabel htmlFor="lib-url">URL *</FieldLabel>
              <Input
                id="lib-url"
                required
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel htmlFor="lib-type">Type</FieldLabel>
              <Select
                id="lib-type"
                value={resourceType}
                onChange={e => setResourceType(e.target.value as ResourceType)}
              >
                <option value="youtube">YouTube</option>
                <option value="docs">Docs</option>
                <option value="course">Course</option>
                <option value="practice">Practice</option>
                <option value="article">Article</option>
                <option value="repo">GitHub Repo</option>
                <option value="book">Book / PDF</option>
                <option value="portal">Portal</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="lib-priority">Priority</FieldLabel>
              <Select
                id="lib-priority"
                value={priority}
                onChange={e => setPriority(e.target.value as PriorityLevel)}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <FieldLabel htmlFor="lib-shelf">Shelf</FieldLabel>
              <Input id="lib-shelf" value={shelf} onChange={e => setShelf(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="lib-units">Total Units</FieldLabel>
              <Input
                id="lib-units"
                type="number"
                min={1}
                value={totalUnits}
                onChange={e => setTotalUnits(Number(e.target.value))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="lib-label">Unit Label</FieldLabel>
              <Input id="lib-label" value={unitLabel} onChange={e => setUnitLabel(e.target.value)} />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="lib-desc">Goal / Note</FieldLabel>
            <Input
              id="lib-desc"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Personal study target"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Resource
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
