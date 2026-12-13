-- VYORA Migration 004: RLS security fixes, safe public profile view,
-- pod recursion fix + RPCs, signup handle truncation, and atomic focus/streak logging.

-- 1. SECURITY DEFINER helpers (prevent RLS recursion and private column exposure)
CREATE OR REPLACE FUNCTION public.is_profile_public(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_user_id AND p.is_public = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_pod_member(p_pod_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pod_members pm
    WHERE pm.pod_id = p_pod_id AND pm.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_profile_public(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_profile_public(UUID) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_pod_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_pod_member(UUID) TO authenticated;

-- 2. Lock down public.profiles so extension_api_key is readable ONLY by the owner
DROP POLICY IF EXISTS "profiles_select_public_or_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  id,
  handle,
  full_name,
  avatar_url,
  college,
  branch,
  current_year,
  grad_year,
  target_track,
  known_skills,
  leetcode_username,
  github_username,
  streak_days,
  total_study_minutes,
  is_public
FROM public.profiles
WHERE is_public = TRUE;

ALTER VIEW public.public_profiles SET (security_invoker = false);
REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- Keep public /u/<handle> aggregate reads working via helper instead of direct profiles SELECT
DROP POLICY IF EXISTS "user_roadmap_progress_public_read" ON public.user_roadmap_progress;
CREATE POLICY "user_roadmap_progress_public_read" ON public.user_roadmap_progress
  FOR SELECT USING (public.is_profile_public(user_id));

DROP POLICY IF EXISTS "dsa_problems_public_read" ON public.dsa_problems;
CREATE POLICY "dsa_problems_public_read" ON public.dsa_problems
  FOR SELECT USING (public.is_profile_public(user_id));

DROP POLICY IF EXISTS "projects_public_featured" ON public.projects;
CREATE POLICY "projects_public_featured" ON public.projects
  FOR SELECT USING (is_featured = TRUE AND public.is_profile_public(user_id));

-- 3. Prevent forging official roadmaps
DROP POLICY IF EXISTS "roadmaps_insert_own" ON public.roadmaps;
CREATE POLICY "roadmaps_insert_own" ON public.roadmaps
  FOR INSERT WITH CHECK (auth.uid() = owner_id AND is_official = FALSE);

DROP POLICY IF EXISTS "roadmaps_update_own" ON public.roadmaps;
CREATE POLICY "roadmaps_update_own" ON public.roadmaps
  FOR UPDATE USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id AND is_official = FALSE);

-- 4. Fix pod_members RLS infinite recursion (42P17) and block unauthorized joins/leader elevation
DROP POLICY IF EXISTS "study_pods_select_member" ON public.study_pods;
CREATE POLICY "study_pods_select_member" ON public.study_pods
  FOR SELECT USING (created_by = auth.uid() OR public.is_pod_member(id));

DROP POLICY IF EXISTS "pod_members_select_same_pod" ON public.pod_members;
CREATE POLICY "pod_members_select_same_pod" ON public.pod_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_pod_member(pod_id));

DROP POLICY IF EXISTS "pod_members_join_self" ON public.pod_members;
CREATE POLICY "pod_members_join_self" ON public.pod_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND role = 'leader'
    AND EXISTS (
      SELECT 1 FROM public.study_pods sp
      WHERE sp.id = pod_id AND sp.created_by = auth.uid()
    )
  );

-- 5. Atomic Pod RPCs (create, join with invite code + max_members check, and read teammates)
CREATE OR REPLACE FUNCTION public.create_study_pod(
  p_name TEXT,
  p_college_tag TEXT DEFAULT ''
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  college_tag TEXT,
  invite_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean_name TEXT := trim(coalesce(p_name, ''));
  v_pod public.study_pods%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED';
  END IF;
  IF char_length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'INVALID_POD_NAME';
  END IF;

  INSERT INTO public.study_pods (name, college_tag, created_by)
  VALUES (v_clean_name, trim(coalesce(p_college_tag, '')), v_uid)
  RETURNING * INTO v_pod;

  INSERT INTO public.pod_members (pod_id, user_id, role)
  VALUES (v_pod.id, v_uid, 'leader');

  RETURN QUERY SELECT v_pod.id, v_pod.name, v_pod.college_tag, v_pod.invite_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_pod_by_code(p_invite_code TEXT)
RETURNS TABLE (
  pod_id UUID,
  pod_name TEXT,
  already_member BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT := upper(trim(coalesce(p_invite_code, '')));
  v_pod public.study_pods%ROWTYPE;
  v_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED';
  END IF;

  SELECT sp.* INTO v_pod
  FROM public.study_pods sp
  WHERE sp.invite_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'POD_NOT_FOUND';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.pod_members pm
    WHERE pm.pod_id = v_pod.id AND pm.user_id = v_uid
  ) THEN
    RETURN QUERY SELECT v_pod.id, v_pod.name, TRUE;
    RETURN;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.pod_members pm
  WHERE pm.pod_id = v_pod.id;

  IF v_count >= v_pod.max_members THEN
    RAISE EXCEPTION 'POD_FULL';
  END IF;

  INSERT INTO public.pod_members (pod_id, user_id, role)
  VALUES (v_pod.id, v_uid, 'member');

  RETURN QUERY SELECT v_pod.id, v_pod.name, FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_pod_members(p_pod_ids UUID[])
RETURNS TABLE (
  pod_id UUID,
  user_id UUID,
  role TEXT,
  full_name TEXT,
  handle TEXT,
  streak_days INTEGER,
  total_study_minutes INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    pm.pod_id,
    pm.user_id,
    pm.role,
    p.full_name,
    p.handle,
    p.streak_days,
    p.total_study_minutes
  FROM public.pod_members pm
  JOIN public.profiles p ON p.id = pm.user_id
  WHERE pm.pod_id = ANY(p_pod_ids)
    AND public.is_pod_member(pm.pod_id);
$$;

REVOKE ALL ON FUNCTION public.create_study_pod(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_study_pod(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.join_pod_by_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_pod_by_code(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_pod_members(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_pod_members(UUID[]) TO authenticated;

-- 6. Atomic focus sprint logging + streak_days update
CREATE OR REPLACE FUNCTION public.log_focus_session(
  p_duration_minutes INTEGER,
  p_local_date DATE,
  p_track_label TEXT DEFAULT 'Focus Sprint'
)
RETURNS TABLE (
  streak_days INTEGER,
  total_study_minutes INTEGER,
  last_active_date DATE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prev_streak INTEGER;
  v_prev_total INTEGER;
  v_prev_date DATE;
  v_next_streak INTEGER;
  v_next_total INTEGER;
  v_next_date DATE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED';
  END IF;
  IF p_duration_minutes < 1 OR p_duration_minutes > 480 THEN
    RAISE EXCEPTION 'INVALID_DURATION';
  END IF;

  INSERT INTO public.study_sessions (user_id, track_label, duration_minutes)
  VALUES (v_uid, coalesce(nullif(trim(p_track_label), ''), 'Focus Sprint'), p_duration_minutes);

  SELECT p.streak_days, p.total_study_minutes, p.last_active_date
  INTO v_prev_streak, v_prev_total, v_prev_date
  FROM public.profiles p
  WHERE p.id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  IF v_prev_date IS NULL THEN
    v_next_streak := 1;
  ELSIF v_prev_date >= p_local_date THEN
    v_next_streak := GREATEST(v_prev_streak, 1);
  ELSIF v_prev_date = p_local_date - 1 THEN
    v_next_streak := v_prev_streak + 1;
  ELSE
    v_next_streak := 1;
  END IF;

  v_next_total := coalesce(v_prev_total, 0) + p_duration_minutes;
  v_next_date := GREATEST(coalesce(v_prev_date, p_local_date), p_local_date);

  UPDATE public.profiles p
  SET
    streak_days = v_next_streak,
    total_study_minutes = v_next_total,
    last_active_date = v_next_date,
    updated_at = NOW()
  WHERE p.id = v_uid;

  RETURN QUERY SELECT v_next_streak, v_next_total, v_next_date;
END;
$$;

REVOKE ALL ON FUNCTION public.log_focus_session(INTEGER, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_focus_session(INTEGER, DATE, TEXT) TO authenticated;

-- 7. Extension API key rotation RPC
CREATE OR REPLACE FUNCTION public.rotate_extension_api_key()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_new_key TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED';
  END IF;

  UPDATE public.profiles
  SET
    extension_api_key = encode(gen_random_bytes(24), 'hex'),
    updated_at = NOW()
  WHERE id = v_uid
  RETURNING extension_api_key INTO v_new_key;

  RETURN v_new_key;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_extension_api_key() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_extension_api_key() TO authenticated;

-- 8. Truncate handle prefix to 27 chars so base_handle + '_' + 4 hex chars <= 32 chars
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  base_handle TEXT;
BEGIN
  base_handle := left(
    lower(regexp_replace(
      coalesce(NEW.raw_user_meta_data->>'user_name', split_part(NEW.email, '@', 1), 'user'),
      '[^a-z0-9_]', '', 'g'
    )),
    27
  );
  IF char_length(base_handle) < 3 THEN
    base_handle := 'vyora_' || substr(NEW.id::TEXT, 1, 6);
  END IF;

  INSERT INTO public.profiles (id, handle, full_name, avatar_url)
  VALUES (
    NEW.id,
    base_handle || '_' || substr(NEW.id::TEXT, 1, 4),
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    coalesce(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 9. Deduplicate and prevent duplicate tracked applications per opportunity
DELETE FROM public.user_applications a
USING public.user_applications b
WHERE a.opportunity_id IS NOT NULL
  AND a.user_id = b.user_id
  AND a.opportunity_id = b.opportunity_id
  AND a.ctid > b.ctid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_applications_unique_opp
  ON public.user_applications (user_id, opportunity_id)
  WHERE opportunity_id IS NOT NULL;

-- Uncomment if you shared the live link publicly and want to rotate all existing keys right now:
-- UPDATE public.profiles SET extension_api_key = encode(gen_random_bytes(24), 'hex'), updated_at = NOW();