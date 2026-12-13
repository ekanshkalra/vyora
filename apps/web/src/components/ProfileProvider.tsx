'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types/database';

export interface BasicIdentity {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
}

export interface ProfileMetrics {
  sessionResolveMs: number | null;
  profileQueryMs: number | null;
  totalHydrateMs: number | null;
  fetchCount: number;
}

interface ProfileContextValue {
  session: Session | null;
  identity: BasicIdentity | null;
  profile: Profile | null;
  authChecked: boolean;
  loading: boolean;
  error: string | null;
  metrics: ProfileMetrics;
  refreshProfile: (force?: boolean) => Promise<Profile | null>;
  patchProfile: (updater: Partial<Profile> | ((prev: Profile) => Profile)) => void;
}

const PROTECTED_ROUTES = [
  '/dashboard',
  '/onboarding',
  '/roadmaps',
  '/library',
  '/dsa',
  '/opportunities',
  '/resume',
  '/settings'
];

const ProfileContext = createContext<ProfileContextValue>({
  session: null,
  identity: null,
  profile: null,
  authChecked: false,
  loading: true,
  error: null,
  metrics: {
    sessionResolveMs: null,
    profileQueryMs: null,
    totalHydrateMs: null,
    fetchCount: 0
  },
  refreshProfile: async () => null,
  patchProfile: () => {}
});

function extractIdentity(session: Session | null): BasicIdentity | null {
  const user = session?.user;
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    String(meta.full_name || meta.name || meta.user_name || user.email?.split('@')[0] || 'Student');
  const avatarUrl = String(meta.avatar_url || '');
  return {
    id: user.id,
    email: user.email || '',
    displayName,
    avatarUrl
  };
}

function safeMark(name: string) {
  if (typeof performance !== 'undefined' && performance.mark) {
    try {
      performance.mark(name);
    } catch {
      // Ignore unsupported performance mark errors
    }
  }
}

function safeMeasure(name: string, startMark: string, endMark: string): number | null {
  if (typeof performance !== 'undefined' && performance.measure) {
    try {
      const entry = performance.measure(name, startMark, endMark);
      return Number(entry.duration.toFixed(1));
    } catch {
      return null;
    }
  }
  return null;
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [identity, setIdentity] = useState<BasicIdentity | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ProfileMetrics>({
    sessionResolveMs: null,
    profileQueryMs: null,
    totalHydrateMs: null,
    fetchCount: 0
  });

  const inFlightRef = useRef<Promise<Profile | null> | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const profileRef = useRef<Profile | null>(null);
  const requestIdRef = useRef<number>(0);

  sessionRef.current = session;
  profileRef.current = profile;

  const fetchProfileForUser = useCallback(
    async (userId: string, force = false): Promise<Profile | null> => {
      if (!force && loadedUserIdRef.current === userId && profileRef.current) {
        return profileRef.current;
      }
      if (!force && inFlightRef.current) {
        return inFlightRef.current;
      }

      const reqId = ++requestIdRef.current;
      const promise = (async (): Promise<Profile | null> => {
        setLoading(true);
        setError(null);
        safeMark('vyora:profile-query-start');

        try {
          const { data, error: queryError } = await supabase
            .from('profiles')
            .select(
              'id, handle, full_name, avatar_url, college, branch, current_year, grad_year, target_track, daily_minutes, known_skills, leetcode_username, github_username, extension_api_key, streak_days, total_study_minutes, last_active_date, is_public, onboarding_completed'
            )
            .eq('id', userId)
            .single();

          if (reqId !== requestIdRef.current) {
            return null;
          }

          safeMark('vyora:profile-query-end');
          const queryMs = safeMeasure(
            'vyora:profile-query',
            'vyora:profile-query-start',
            'vyora:profile-query-end'
          );
          const totalMs = safeMeasure(
            'vyora:profile-hydrate',
            'vyora:provider-init',
            'vyora:profile-query-end'
          );

          if (queryError) {
            setError(queryError.message || 'Failed to load profile.');
            return null;
          }

          const typed = (data as Profile) || null;
          loadedUserIdRef.current = userId;
          setProfile(typed);
          setMetrics(prev => ({
            ...prev,
            profileQueryMs: queryMs ?? prev.profileQueryMs,
            totalHydrateMs: totalMs ?? prev.totalHydrateMs,
            fetchCount: prev.fetchCount + 1
          }));
          return typed;
        } catch (err) {
          if (reqId === requestIdRef.current) {
            setError(err instanceof Error ? err.message : 'Network error loading profile.');
          }
          return null;
        } finally {
          if (reqId === requestIdRef.current) {
            setLoading(false);
            inFlightRef.current = null;
          }
        }
      })();

      inFlightRef.current = promise;
      return promise;
    },
    [supabase]
  );

  useEffect(() => {
    let active = true;
    safeMark('vyora:provider-init');

    async function init() {
      const { data: { session: initialSession }, error: sessionErr } = await supabase.auth.getSession();
      if (!active) return;

      safeMark('vyora:session-resolved');
      const sessionMs = safeMeasure(
        'vyora:session-resolve',
        'vyora:provider-init',
        'vyora:session-resolved'
      );

      setMetrics(prev => ({ ...prev, sessionResolveMs: sessionMs }));
      sessionRef.current = initialSession;
      setSession(initialSession);
      setIdentity(extractIdentity(initialSession));
      setAuthChecked(true);

      if (sessionErr) {
        setError(sessionErr.message);
        setLoading(false);
        return;
      }

      if (!initialSession?.user) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setLoading(false);
        return;
      }

      await fetchProfileForUser(initialSession.user.id);
    }

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      // Avoid duplicate initial fetch on Supabase's INITIAL_SESSION emission
      if (event === 'INITIAL_SESSION') return;

      sessionRef.current = nextSession;
      setSession(nextSession);
      setIdentity(extractIdentity(nextSession));
      setAuthChecked(true);

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        requestIdRef.current += 1;
        loadedUserIdRef.current = null;
        inFlightRef.current = null;
        setProfile(null);
        setError(null);
        setLoading(false);
        return;
      }

      if (nextSession.user.id !== loadedUserIdRef.current) {
        fetchProfileForUser(nextSession.user.id, true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchProfileForUser, supabase]);

  // Enforce onboarding completion globally on protected routes
  useEffect(() => {
    if (!authChecked || !profile) return;
    const isProtected = PROTECTED_ROUTES.some(p => pathname.startsWith(p));
    if (isProtected && !profile.onboarding_completed && !pathname.startsWith('/onboarding')) {
      router.replace('/onboarding');
    }
  }, [authChecked, pathname, profile, router]);

  const refreshProfile = useCallback(
    async (force = true): Promise<Profile | null> => {
      let userId = sessionRef.current?.user?.id;
      if (!userId) {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id;
      }
      if (!userId) return null;
      return fetchProfileForUser(userId, force);
    },
    [fetchProfileForUser, supabase]
  );

  const patchProfile = useCallback(
    (updater: Partial<Profile> | ((prev: Profile) => Profile)) => {
      setProfile(prev => {
        if (!prev) return prev;
        return typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      });
    },
    []
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      session,
      identity,
      profile,
      authChecked,
      loading,
      error,
      metrics,
      refreshProfile,
      patchProfile
    }),
    [session, identity, profile, authChecked, loading, error, metrics, refreshProfile, patchProfile]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  return useContext(ProfileContext);
}
