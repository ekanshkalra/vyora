import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/dashboard';
  // Allow only relative in-app paths (block protocol-relative //evil.com or external URLs)
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/dashboard';
  }
  return raw;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = sanitizeNextPath(searchParams.get('next'));

  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('onboarding_completed')
          .eq('id', user.id)
          .single();
        const dest = profile?.onboarding_completed ? next : '/onboarding';
        return NextResponse.redirect(`${origin}${dest}`);
      }
    }
  }
  return NextResponse.redirect(`${origin}/?error=auth_failed`);
}
