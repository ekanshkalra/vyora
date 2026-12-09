-- VYORA — Progress, in motion.
-- Migration 002: Row-Level Security (RLS) Policies

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roadmap_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_resource_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_pods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pod_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;

-- PROFILES: Own full access; public profiles readable by anyone
CREATE POLICY "profiles_select_public_or_own" ON public.profiles
  FOR SELECT USING (is_public = TRUE OR auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ROADMAPS: Official/public readable by all; owners manage their own forks/tracks
CREATE POLICY "roadmaps_select_public_or_own" ON public.roadmaps
  FOR SELECT USING (is_public = TRUE OR is_official = TRUE OR auth.uid() = owner_id);
CREATE POLICY "roadmaps_insert_own" ON public.roadmaps
  FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "roadmaps_update_own" ON public.roadmaps
  FOR UPDATE USING (auth.uid() = owner_id);
CREATE POLICY "roadmaps_delete_own" ON public.roadmaps
  FOR DELETE USING (auth.uid() = owner_id);

-- ROADMAP NODES: Readable if parent roadmap is readable; editable by roadmap owner
CREATE POLICY "nodes_select_via_roadmap" ON public.roadmap_nodes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.roadmaps r
      WHERE r.id = roadmap_nodes.roadmap_id
        AND (r.is_public = TRUE OR r.is_official = TRUE OR r.owner_id = auth.uid())
    )
  );
CREATE POLICY "nodes_manage_own_roadmap" ON public.roadmap_nodes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.roadmaps r
      WHERE r.id = roadmap_nodes.roadmap_id AND r.owner_id = auth.uid()
    )
  );

-- RESOURCES: Curated (owner_id IS NULL) & public readable by all; personal My Library private to owner
CREATE POLICY "resources_select_public_or_own" ON public.resources
  FOR SELECT USING (owner_id IS NULL OR is_public = TRUE OR auth.uid() = owner_id);
CREATE POLICY "resources_insert_own" ON public.resources
  FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "resources_update_own" ON public.resources
  FOR UPDATE USING (auth.uid() = owner_id);
CREATE POLICY "resources_delete_own" ON public.resources
  FOR DELETE USING (auth.uid() = owner_id);

-- USER ROADMAP PROGRESS: Private to user (public profile aggregates read via safe view or public flag)
CREATE POLICY "user_roadmap_progress_own" ON public.user_roadmap_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_roadmap_progress_public_read" ON public.user_roadmap_progress
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_roadmap_progress.user_id AND p.is_public = TRUE)
  );

-- USER RESOURCE PROGRESS & HISTORY: Private to owner
CREATE POLICY "user_resource_progress_own" ON public.user_resource_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "resource_history_own" ON public.resource_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- DSA PROBLEMS: Own CRUD + public profile count read
CREATE POLICY "dsa_problems_own" ON public.dsa_problems
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "dsa_problems_public_read" ON public.dsa_problems
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = dsa_problems.user_id AND p.is_public = TRUE)
  );

-- PROJECTS: Own CRUD + featured projects visible on public profiles
CREATE POLICY "projects_own" ON public.projects
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "projects_public_featured" ON public.projects
  FOR SELECT USING (
    is_featured = TRUE AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = projects.user_id AND p.is_public = TRUE
    )
  );

-- OPPORTUNITIES: Verified listings readable by everyone
CREATE POLICY "opportunities_select_verified" ON public.opportunities
  FOR SELECT USING (is_verified = TRUE);

-- USER APPLICATIONS: Strictly private to owner
CREATE POLICY "user_applications_own" ON public.user_applications
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- STUDY PODS & MEMBERS: Members can view their pods; leaders can update/delete
CREATE POLICY "study_pods_select_member" ON public.study_pods
  FOR SELECT USING (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.pod_members pm WHERE pm.pod_id = study_pods.id AND pm.user_id = auth.uid()
    )
  );
CREATE POLICY "study_pods_insert_auth" ON public.study_pods
  FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "study_pods_manage_creator" ON public.study_pods
  FOR UPDATE USING (auth.uid() = created_by);
CREATE POLICY "study_pods_delete_creator" ON public.study_pods
  FOR DELETE USING (auth.uid() = created_by);

CREATE POLICY "pod_members_select_same_pod" ON public.pod_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.pod_members me WHERE me.pod_id = pod_members.pod_id AND me.user_id = auth.uid()
    )
  );
CREATE POLICY "pod_members_join_self" ON public.pod_members
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "pod_members_leave_self" ON public.pod_members
  FOR DELETE USING (auth.uid() = user_id);

-- STUDY SESSIONS: Own CRUD
CREATE POLICY "study_sessions_own" ON public.study_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
