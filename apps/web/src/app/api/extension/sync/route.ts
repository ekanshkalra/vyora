import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-vyora-key'
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export async function POST(request: Request) {
  const apiKey = request.headers.get('x-vyora-key')?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: 'Missing x-vyora-key header' }, { status: 401, headers: CORS_HEADERS });
  }

  const body = await request.json().catch(() => null);
  if (!body || !body.url) {
    return NextResponse.json({ error: 'Missing url payload' }, { status: 400, headers: CORS_HEADERS });
  }

  const incomingUrl = String(body.url).trim();
  if (!/^https?:\/\//i.test(incomingUrl)) {
    return NextResponse.json({ error: 'Invalid url protocol' }, { status: 400, headers: CORS_HEADERS });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('extension_api_key', apiKey)
    .single();

  if (profileError || !profile) {
    return NextResponse.json({ error: 'Invalid VYORA extension key' }, { status: 401, headers: CORS_HEADERS });
  }

  const title = String(body.title || incomingUrl).slice(0, 140);
  const progressPct = Math.max(0, Math.min(100, Math.round(Number(body.progress_pct) || 0)));
  const resumeSeconds = Math.max(0, Math.round(Number(body.resume_seconds) || 0));
  const resumeNote = String(body.resume_note || '').slice(0, 160);
  const isYouTube = /youtube\.com|youtu\.be/i.test(incomingUrl);

  // Match existing resource by exact URL first, then safe path-boundary prefix
  const { data: candidates, error: candidatesError } = await supabase
    .from('resources')
    .select('id, url, total_units')
    .or(`owner_id.eq.${profile.id},owner_id.is.null`);

  if (candidatesError) {
    return NextResponse.json({ error: 'Failed to lookup resources' }, { status: 500, headers: CORS_HEADERS });
  }

  const normIncoming = normalizeUrl(incomingUrl);
  let matched =
    (candidates || []).find(r => normalizeUrl(r.url) === normIncoming) ||
    (candidates || []).find(r => {
      const normCandidate = normalizeUrl(r.url);
      return (
        normIncoming.startsWith(`${normCandidate}/`) ||
        normIncoming.startsWith(`${normCandidate}?`)
      );
    });

  // Auto-save new study link to My Library if not found
  if (!matched) {
    const { data: created, error: createError } = await supabase
      .from('resources')
      .insert({
        owner_id: profile.id,
        title,
        url: incomingUrl,
        category: 'My Library',
        shelf: isYouTube ? 'YouTube Auto-Tracked' : 'Docs Auto-Tracked',
        resource_type: isYouTube ? 'youtube' : 'docs',
        priority: 'medium',
        total_units: 100,
        unit_label: '%',
        description: 'Auto-captured via VYORA Chrome Extension'
      })
      .select('id, url, total_units')
      .single();

    if (createError) {
      return NextResponse.json({ error: 'Failed to create resource' }, { status: 500, headers: CORS_HEADERS });
    }
    matched = created || undefined;
  }

  if (!matched) {
    return NextResponse.json({ error: 'Failed to resolve resource' }, { status: 500, headers: CORS_HEADERS });
  }

  const { data: existing } = await supabase
    .from('user_resource_progress')
    .select('visits_count, progress_pct')
    .eq('user_id', profile.id)
    .eq('resource_id', matched.id)
    .maybeSingle();

  const bestPct = Math.max(existing?.progress_pct || 0, progressPct);
  const completedUnits = Math.round((bestPct / 100) * (matched.total_units || 100));

  const { error: upsertError } = await supabase.from('user_resource_progress').upsert(
    {
      user_id: profile.id,
      resource_id: matched.id,
      progress_pct: bestPct,
      completed_units: completedUnits,
      visits_count: (existing?.visits_count || 0) + 1,
      resume_seconds: resumeSeconds,
      resume_note: resumeNote,
      last_opened_at: new Date().toISOString()
    },
    { onConflict: 'user_id,resource_id' }
  );

  if (upsertError) {
    return NextResponse.json({ error: 'Failed to update progress' }, { status: 500, headers: CORS_HEADERS });
  }

  const { error: historyError } = await supabase.from('resource_history').insert({
    user_id: profile.id,
    resource_id: matched.id,
    action: bestPct === 100 ? 'completed' : 'extension_sync',
    progress_pct: bestPct,
    source: 'extension'
  });

  if (historyError) {
    return NextResponse.json({ error: 'Failed to log sync history' }, { status: 500, headers: CORS_HEADERS });
  }

  return NextResponse.json(
    { ok: true, resource_id: matched.id, progress_pct: bestPct },
    { status: 200, headers: CORS_HEADERS }
  );
}
