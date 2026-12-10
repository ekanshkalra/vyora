'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/Navbar';
import type { Roadmap, RoadmapNode, NodeStatus } from '@/types/database';
import { GitFork, CheckCircle2, Circle, FastForward } from 'lucide-react';

export default function RoadmapsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [nodes, setNodes] = useState<RoadmapNode[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, NodeStatus>>({});
  const [forking, setForking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      const { data: rms } = await supabase.from('roadmaps').select('*').order('is_official', { ascending: false });
      if (rms && rms.length > 0) {
        setRoadmaps(rms as Roadmap[]);
        setSelectedId(rms[0].id);
      }
    }
    load();
  }, [supabase]);

  useEffect(() => {
    if (!selectedId) return;
    async function loadNodes() {
      const { data: { user } } = await supabase.auth.getUser();
      const [{ data: ns }, { data: prog }] = await Promise.all([
        supabase.from('roadmap_nodes').select('*').eq('roadmap_id', selectedId).order('month_index').order('sort_order'),
        user
          ? supabase.from('user_roadmap_progress').select('node_id, status').eq('user_id', user.id).eq('roadmap_id', selectedId)
          : Promise.resolve({ data: [] })
      ]);
      setNodes((ns || []) as RoadmapNode[]);
      const map: Record<string, NodeStatus> = {};
      (prog || []).forEach((p: { node_id: string; status: NodeStatus }) => { map[p.node_id] = p.status; });
      setStatusMap(map);
    }
    loadNodes();
  }, [selectedId, supabase]);

  async function toggleNode(node: RoadmapNode) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const next: NodeStatus = statusMap[node.id] === 'completed' ? 'not_started' : 'completed';
    setStatusMap(prev => ({ ...prev, [node.id]: next }));
    await supabase.from('user_roadmap_progress').upsert({
      user_id: user.id,
      roadmap_id: node.roadmap_id,
      node_id: node.id,
      status: next,
      completed_at: next === 'completed' ? new Date().toISOString() : null
    }, { onConflict: 'user_id,node_id' });
  }

  async function forkSelectedRoadmap() {
    const current = roadmaps.find(r => r.id === selectedId);
    const { data: { user } } = await supabase.auth.getUser();
    if (!current || !user) return;
    setForking(true);
    const slug = `${current.slug}-fork-${Date.now().toString(36)}`;
    const { data: forked } = await supabase.from('roadmaps').insert({
      owner_id: user.id,
      parent_roadmap_id: current.id,
      slug,
      title: `${current.title} (My Fork)`,
      description: current.description,
      track: current.track,
      is_official: false,
      is_public: true
    }).select().single();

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
      setMessage('Forked roadmap to your account!');
    }
    setForking(false);
  }

  const completedCount = nodes.filter(n => statusMap[n.id] === 'completed' || statusMap[n.id] === 'skipped').length;
  const pct = nodes.length > 0 ? Math.round((completedCount / nodes.length) * 100) : 0;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Dynamic &amp; Forkable Roadmaps</h1>
            <p className="text-sm text-slate-400">Check off milestones, skip known foundations, or fork any community track to customize it.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              {roadmaps.map(r => (
                <option key={r.id} value={r.id}>{r.is_official ? '★ ' : ''}{r.title}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={forking}
              onClick={forkSelectedRoadmap}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
            >
              <GitFork className="w-3.5 h-3.5" /> {forking ? 'Forking...' : 'Fork Roadmap'}
            </button>
          </div>
        </div>

        {message && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">{message}</div>}

        <div className="glass-card rounded-2xl p-4">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300 font-semibold">Track Completion</span>
            <span className="font-mono text-emerald-400">{completedCount}/{nodes.length} · {pct}%</span>
          </div>
          <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {nodes.map(node => {
            const st = statusMap[node.id] || 'not_started';
            return (
              <div key={node.id} className="glass-card rounded-2xl p-4 flex items-start gap-3">
                <button type="button" onClick={() => toggleNode(node)} className="mt-0.5 shrink-0">
                  {st === 'completed' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : st === 'skipped' ? (
                    <FastForward className="w-5 h-5 text-sky-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-600 hover:text-emerald-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold uppercase text-emerald-400">Month {node.month_index} · {node.phase}</span>
                    <span className="font-mono text-slate-400">{node.est_hours}h</span>
                  </div>
                  <h3 className={`text-sm font-bold mt-1 ${st === 'completed' || st === 'skipped' ? 'line-through text-slate-500' : 'text-white'}`}>
                    {node.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">{node.description}</p>
                  {st === 'skipped' && (
                    <span className="inline-block mt-2 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-300">
                      Auto-skipped from onboarding
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
