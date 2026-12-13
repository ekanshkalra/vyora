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

  if (!username || !/^[a-zA-Z0-9_-]{1,40}$/.test(username)) {
    return NextResponse.json({ error: 'Valid LeetCode username required' }, { status: 400 });
  }

  try {
    const res = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `query userStats($username: String!) {
          matchedUser(username: $username) {
            username
            submitStats { acSubmissionNum { difficulty count } }
          }
        }`,
        variables: { username }
      }),
      next: { revalidate: 300 }
    });

    if (!res.ok) {
      if (res.status === 403 || res.status === 429) {
        return NextResponse.json({ error: 'LeetCode rate limit reached. Try again later.' }, { status: 429 });
      }
      return NextResponse.json({ error: 'LeetCode API request failed' }, { status: 502 });
    }

    const json = await res.json();
    const stats = json?.data?.matchedUser?.submitStats?.acSubmissionNum;
    if (!stats) {
      return NextResponse.json({ error: 'LeetCode user not found' }, { status: 404 });
    }

    const mapped = Object.fromEntries(
      stats.map((s: { difficulty: string; count: number }) => [s.difficulty.toLowerCase(), s.count])
    );
    return NextResponse.json({
      username,
      total: mapped.all || 0,
      easy: mapped.easy || 0,
      medium: mapped.medium || 0,
      hard: mapped.hard || 0
    });
  } catch {
    return NextResponse.json({ error: 'Failed to reach LeetCode API' }, { status: 502 });
  }
}
