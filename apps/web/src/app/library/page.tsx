'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { ResourceItem, ResourceType, PriorityLevel, UserResourceProgress } from '@/types/database';
import { ExternalLink, PlusCircle, Trash2 } from 'lucide-react';

export default function MyLibraryPage() {
  const supabase = useMemo(() => createClient(), []);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, UserResourceProgress>>({});
  const [userId, setUserId] = useState<string>('');
  const [shelfFilter, setShelfFilter] = useState('ALL');

  // Form state
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [resourceType, setResourceType] = useState<ResourceType>('youtube');
  const [shelf, setShelf] = useState('C++ & DSA');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [totalUnits, setTotalUnits] = useState(20);
  const [unitLabel, setUnitLabel] = useState('videos');
  const [description, setDescription] = useState('');

  async function loadAll() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [{ data: res }, { data: prog }] = await Promise.all([
      supabase.from('resources').select('*').order('created_at', { ascending: false }),
      supabase.from('user_resource_progress').select('*').eq('user_id', user.id)
    ]);
    setResources((res || []) as ResourceItem[]);
    const map: Record<string, UserResourceProgress> = {};
    (prog || []).forEach((p: UserResourceProgress) => { map[p.resource_id] = p; });
    setProgressMap(map);
  }

  useEffect(() => { loadAll(); }, []);

  async function addPersonalResource(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !title.trim() || !url.trim()) return;
    const { data } = await supabase.from('resources').insert({
      owner_id: userId,
      title: title.trim(),
      url: url.trim(),
      category: 'My Library',
      shelf: shelf.trim() || 'General',
      resource_type: resourceType,
      priority,
      total_units: Math.max(1, totalUnits),
      unit_label: unitLabel.trim() || 'items',
      description: description.trim()
    }).select().single();

    if (data) {
      setResources(prev => [data as ResourceItem, ...prev]);
      setTitle('');
      setUrl('');
      setDescription('');
    }
  }

  async function trackOpen(res: ResourceItem) {
    if (!userId) return;
    const cur = progressMap[res.id];
    const visits = (cur?.visits_count || 0) + 1;
    const pct = cur?.progress_pct || 5;
    const { data } = await supabase.from('user_resource_progress').upsert({
      user_id: userId,
      resource_id: res.id,
      visits_count: visits,
      progress_pct: pct,
      last_opened_at: new Date().toISOString()
    }, { onConflict: 'user_id,resource_id' }).select().single();

    await supabase.from('resource_history').insert({
      user_id: userId,
      resource_id: res.id,
      action: 'opened',
      progress_pct: pct,
      source: 'web'
    });

    if (data) setProgressMap(prev => ({ ...prev, [res.id]: data as UserResourceProgress }));
  }

  async function updatePct(res: ResourceItem, pct: number) {
    if (!userId) return;
    const clamped = Math.max(0, Math.min(100, pct));
    const units = Math.round((clamped / 100) * res.total_units);
    const { data } = await supabase.from('user_resource_progress').upsert({
      user_id: userId,
      resource_id: res.id,
      progress_pct: clamped,
      completed_units: units,
      last_opened_at: new Date().toISOString()
    }, { onConflict: 'user_id,resource_id' }).select().single();

    await supabase.from('resource_history').insert({
      user_id: userId,
      resource_id: res.id,
      action: clamped === 100 ? 'completed' : 'progress_updated',
      progress_pct: clamped,
      source: 'web'
    });

    if (data) setProgressMap(prev => ({ ...prev, [res.id]: data as UserResourceProgress }));
  }

  async function deletePersonal(id: string) {
    await supabase.from('resources').delete().eq('id', id);
    setResources(prev => prev.filter(r => r.id !== id));
  }

  const shelves = Array.from(new Set(resources.map(r => r.shelf || 'General')));
  const visible = shelfFilter === 'ALL' ? resources : resources.filter(r => r.shelf === shelfFilter);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">My Library &amp; Resource Watch Bars</h1>
          <p className="text-sm text-slate-400">Add playlists, docs, or books—synced in real time with your Chrome extension and Supabase cloud.</p>
        </div>

        <form onSubmit={addPersonalResource} className="glass-card rounded-2xl p-5 border-l-4 border-l-emerald-400 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4">
            <label className="block text-[11px] text-slate-400 mb-1">Title *</label>
            <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Playlist or Docs title" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-4">
            <label className="block text-[11px] text-slate-400 mb-1">URL *</label>
            <input required type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Type</label>
            <select value={resourceType} onChange={e => setResourceType(e.target.value as ResourceType)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              <option value="youtube">YouTube</option>
              <option value="docs">Docs</option>
              <option value="course">Course</option>
              <option value="article">Article</option>
              <option value="repo">GitHub Repo</option>
              <option value="book">Book / PDF</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Priority</label>
            <select value={priority} onChange={e => setPriority(e.target.value as PriorityLevel)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="lg:col-span-3">
            <label className="block text-[11px] text-slate-400 mb-1">Shelf / Tag</label>
            <input value={shelf} onChange={e => setShelf(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Total Units</label>
            <input type="number" min={1} value={totalUnits} onChange={e => setTotalUnits(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Unit Label</label>
            <input value={unitLabel} onChange={e => setUnitLabel(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-[11px] text-slate-400 mb-1">Note</label>
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Personal study goal" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div className="lg:col-span-2 flex items-end">
            <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition">
              <PlusCircle className="w-4 h-4" /> Save
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2">
          {['ALL', ...shelves].map(sh => (
            <button
              key={sh}
              type="button"
              onClick={() => setShelfFilter(sh)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                shelfFilter === sh ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-900 text-slate-300 border-slate-800'
              }`}
            >
              {sh === 'ALL' ? `All (${resources.length})` : sh}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map(res => {
            const p = progressMap[res.id];
            const pct = p?.progress_pct || 0;
            const visits = p?.visits_count || 0;
            return (
              <article key={res.id} className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between">
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold uppercase">{res.resource_type}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">{res.shelf}</span>
                    </div>
                    {res.owner_id === userId && (
                      <button type="button" onClick={() => deletePersonal(res.id)} className="text-slate-500 hover:text-rose-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackOpen(res)}
                    className="text-sm font-bold text-white hover:text-emerald-300 inline-flex items-center gap-1.5"
                  >
                    {res.title} <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                  <p className="text-xs text-slate-400">{res.description}</p>

                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span>Opened {visits}×</span>
                    <span className="text-white">{p?.completed_units || 0}/{res.total_units} {res.unit_label} ({pct}%)</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pct}
                    onChange={e => updatePct(res, Number(e.target.value))}
                    className="w-full accent-rose-500"
                  />
                </div>
                <div className="h-1.5 bg-slate-800 w-full">
                  <div
                    className={`h-full transition-all duration-300 ${res.resource_type === 'youtube' ? 'bg-gradient-to-r from-rose-500 to-orange-400' : 'bg-gradient-to-r from-emerald-400 to-sky-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
