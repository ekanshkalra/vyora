import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const username = searchParams.get('username')?.trim();

  if (!username || !/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
    return NextResponse.json({ error: 'Valid GitHub username required' }, { status: 400 });
  }

  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

    const [userRes, eventsRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, { headers, next: { revalidate: 300 } }),
      fetch(`https://api.github.com/users/${username}/events/public?per_page=30`, { headers, next: { revalidate: 300 } })
    ]);

    if (!userRes.ok) {
      return NextResponse.json({ error: 'GitHub user not found' }, { status: 404 });
    }

    const user = await userRes.json();
    const events = eventsRes.ok ? await eventsRes.json() : [];
    const recentPushes = Array.isArray(events)
      ? events.filter((e: { type: string }) => e.type === 'PushEvent').length
      : 0;

    return NextResponse.json({
      username: user.login,
      publicRepos: user.public_repos || 0,
      followers: user.followers || 0,
      recentPushEvents: recentPushes,
      profileUrl: user.html_url
    });
  } catch {
    return NextResponse.json({ error: 'Failed to reach GitHub API' }, { status: 502 });
  }
}
