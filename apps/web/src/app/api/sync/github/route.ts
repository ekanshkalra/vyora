import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const username = searchParams.get('username')?.trim();

  if (!username || !/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
    return NextResponse.json({ error: 'Valid GitHub username required' }, { status: 400 });
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'vyora-app'
    };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

    const [userRes, eventsRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, { headers, next: { revalidate: 300 } }),
      fetch(`https://api.github.com/users/${username}/events/public?per_page=30`, { headers, next: { revalidate: 300 } })
    ]);

    if (!userRes.ok) {
      if (userRes.status === 404) {
        return NextResponse.json({ error: 'GitHub user not found' }, { status: 404 });
      }
      if (userRes.status === 403 || userRes.status === 429) {
        return NextResponse.json({ error: 'GitHub API rate limit exceeded. Try again later.' }, { status: 429 });
      }
      return NextResponse.json({ error: 'GitHub API request failed' }, { status: 502 });
    }

    const ghUser = await userRes.json();
    const events = eventsRes.ok ? await eventsRes.json() : [];
    const recentPushes = Array.isArray(events)
      ? events.filter((e: { type: string }) => e.type === 'PushEvent').length
      : 0;

    return NextResponse.json({
      username: ghUser.login,
      publicRepos: ghUser.public_repos || 0,
      followers: ghUser.followers || 0,
      recentPushEvents: recentPushes,
      profileUrl: ghUser.html_url
    });
  } catch {
    return NextResponse.json({ error: 'Failed to reach GitHub API' }, { status: 502 });
  }
}
