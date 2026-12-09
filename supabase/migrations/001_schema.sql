-- VYORA — Progress, in motion.
-- Migration 001: Core PostgreSQL Schema for Multi-College CS/AI Student Platform

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles & Proof-of-Work Public Identity
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  handle TEXT UNIQUE NOT NULL CHECK (char_length(handle) BETWEEN 3 AND 32),
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  college TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT 'AI/ML',
  current_year SMALLINT NOT NULL DEFAULT 1 CHECK (current_year BETWEEN 1 AND 5),
  grad_year SMALLINT NOT NULL DEFAULT 2030,
  target_track TEXT NOT NULL DEFAULT 'sde_aiml'
    CHECK (target_track IN ('sde', 'aiml', 'sde_aiml', 'fullstack', 'datascience')),
  daily_minutes INTEGER NOT NULL DEFAULT 150 CHECK (daily_minutes BETWEEN 30 AND 600),
  known_skills TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  leetcode_username TEXT DEFAULT '',
  github_username TEXT DEFAULT '',
  extension_api_key TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  streak_days INTEGER NOT NULL DEFAULT 0,
  total_study_minutes INTEGER NOT NULL DEFAULT 0,
  last_active_date DATE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Roadmaps (Official Templates & Forkable Community Roadmaps)
CREATE TABLE IF NOT EXISTS public.roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  parent_roadmap_id UUID REFERENCES public.roadmaps(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  track TEXT NOT NULL DEFAULT 'sde_aiml',
  is_official BOOLEAN NOT NULL DEFAULT FALSE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  forks_count INTEGER NOT NULL DEFAULT 0,
  upvotes_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Resources (Official Curated Catalog + Personal "My Library" Items)
CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug TEXT UNIQUE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'My Library',
  shelf TEXT NOT NULL DEFAULT 'General',
  resource_type TEXT NOT NULL DEFAULT 'docs'
    CHECK (resource_type IN ('youtube', 'docs', 'course', 'practice', 'article', 'repo', 'book', 'portal')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  total_units INTEGER NOT NULL DEFAULT 10 CHECK (total_units >= 1),
  unit_label TEXT NOT NULL DEFAULT 'items',
  description TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Roadmap Nodes (Systematic Month-by-Month Topics with Auto-Skip Skill Tags)
CREATE TABLE IF NOT EXISTS public.roadmap_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID NOT NULL REFERENCES public.roadmaps(id) ON DELETE CASCADE,
  month_index SMALLINT NOT NULL CHECK (month_index BETWEEN 1 AND 12),
  phase TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  skill_tag TEXT DEFAULT '',
  est_hours NUMERIC(4,1) NOT NULL DEFAULT 4.0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  linked_resource_slugs TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]
);

-- 5. Per-User Roadmap Progress
CREATE TABLE IF NOT EXISTS public.user_roadmap_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  roadmap_id UUID NOT NULL REFERENCES public.roadmaps(id) ON DELETE CASCADE,
  node_id UUID NOT NULL REFERENCES public.roadmap_nodes(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'completed', 'skipped')),
  notes TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, node_id)
);

-- 6. Per-User Resource Watch/Read Progress (YouTube-Style Bar + Extension Sync)
CREATE TABLE IF NOT EXISTS public.user_resource_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  completed_units INTEGER NOT NULL DEFAULT 0 CHECK (completed_units >= 0),
  visits_count INTEGER NOT NULL DEFAULT 0 CHECK (visits_count >= 0),
  resume_note TEXT NOT NULL DEFAULT '',
  resume_seconds INTEGER NOT NULL DEFAULT 0 CHECK (resume_seconds >= 0),
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  last_opened_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, resource_id)
);

-- 7. Chronological Link Usage & Watch History
CREATE TABLE IF NOT EXISTS public.resource_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  action TEXT NOT NULL DEFAULT 'opened'
    CHECK (action IN ('opened', 'progress_updated', 'extension_sync', 'completed')),
  progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'extension')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. DSA Problems + SM-2 Spaced-Repetition Revision Queue
CREATE TABLE IF NOT EXISTS public.dsa_problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'leetcode'
    CHECK (platform IN ('leetcode', 'striver', 'codeforces', 'gfg', 'custom')),
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  problem_url TEXT DEFAULT '',
  used_hint BOOLEAN NOT NULL DEFAULT FALSE,
  time_complexity TEXT DEFAULT '',
  space_complexity TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  ease_factor NUMERIC(3,2) NOT NULL DEFAULT 2.50,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_at TIMESTAMPTZ,
  solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Portfolio Projects (Feeds Resume Builder & Public Profile)
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  window_label TEXT NOT NULL DEFAULT '',
  tech_stack TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  repo_url TEXT DEFAULT '',
  demo_url TEXT DEFAULT '',
  impact_summary TEXT NOT NULL DEFAULT '',
  milestones JSONB NOT NULL DEFAULT '[]'::JSONB,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. India Eligibility-Filtered Opportunity Radar
CREATE TABLE IF NOT EXISTS public.opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company TEXT NOT NULL,
  role_title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'internship'
    CHECK (category IN ('internship', 'hackathon', 'gsoc', 'nptel', 'fellowship')),
  eligible_years SMALLINT[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4]::SMALLINT[],
  location TEXT NOT NULL DEFAULT 'India / Remote',
  apply_url TEXT NOT NULL,
  deadline_at TIMESTAMPTZ,
  is_india_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Personal Application Pipeline
CREATE TABLE IF NOT EXISTS public.user_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  role_title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'interested'
    CHECK (status IN ('interested', 'preparing', 'applied', 'assessment', 'interview', 'offer', 'closed')),
  deadline_note TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Accountability Pods (3–5 Student Study Squads)
CREATE TABLE IF NOT EXISTS public.study_pods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  college_tag TEXT DEFAULT '',
  invite_code TEXT UNIQUE NOT NULL DEFAULT upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8)),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  max_members SMALLINT NOT NULL DEFAULT 5 CHECK (max_members BETWEEN 2 AND 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pod_members (
  pod_id UUID NOT NULL REFERENCES public.study_pods(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (pod_id, user_id)
);

-- 13. Focus Study Sessions Log
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_label TEXT NOT NULL DEFAULT 'C++ / DSA',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 480),
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_roadmap_nodes_roadmap ON public.roadmap_nodes(roadmap_id, month_index, sort_order);
CREATE INDEX IF NOT EXISTS idx_user_roadmap_progress_user ON public.user_roadmap_progress(user_id, roadmap_id);
CREATE INDEX IF NOT EXISTS idx_user_resource_progress_user ON public.user_resource_progress(user_id, last_opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_resource_history_user ON public.resource_history(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dsa_problems_review ON public.dsa_problems(user_id, next_review_at) WHERE used_hint = TRUE;
CREATE INDEX IF NOT EXISTS idx_opportunities_deadline ON public.opportunities(deadline_at) WHERE is_verified = TRUE;

-- Auto-create profile row when a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  base_handle TEXT;
BEGIN
  base_handle := lower(regexp_replace(
    coalesce(NEW.raw_user_meta_data->>'user_name', split_part(NEW.email, '@', 1), 'user'),
    '[^a-z0-9_]', '', 'g'
  ));
  IF char_length(base_handle) < 3 THEN
    base_handle := 'vyora_' || substr(NEW.id::TEXT, 1, 6);
  END IF;

  INSERT INTO public.profiles (id, handle, full_name, avatar_url)
  VALUES (
    NEW.id,
    base_handle || '_' || substr(NEW.id::TEXT, 1, 4),
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    coalesce(NEW.raw_user_meta_data->>'avatar_url', '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
