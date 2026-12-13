// VYORA — Progress, in motion.
// Shared TypeScript models aligned with supabase/migrations/001_schema.sql and 004_security_and_pods.sql

export type TargetTrack = 'sde' | 'aiml' | 'sde_aiml' | 'fullstack' | 'datascience';
export type NodeStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';
export type ResourceType = 'youtube' | 'docs' | 'course' | 'practice' | 'article' | 'repo' | 'book' | 'portal';
export type PriorityLevel = 'high' | 'medium' | 'low';
export type ApplicationStatus = 'interested' | 'preparing' | 'applied' | 'assessment' | 'interview' | 'offer' | 'closed';

export interface Profile {
  id: string;
  handle: string;
  full_name: string;
  avatar_url: string;
  college: string;
  branch: string;
  current_year: number;
  grad_year: number;
  target_track: TargetTrack;
  daily_minutes: number;
  known_skills: string[];
  leetcode_username: string;
  github_username: string;
  extension_api_key: string;
  streak_days: number;
  total_study_minutes: number;
  last_active_date: string | null;
  is_public: boolean;
  onboarding_completed: boolean;
}

// Aligned with public.public_profiles view in 004_security_and_pods.sql (excludes extension_api_key)
export interface PublicProfile {
  id: string;
  handle: string;
  full_name: string;
  avatar_url: string;
  college: string;
  branch: string;
  current_year: number;
  grad_year: number;
  target_track: TargetTrack;
  known_skills: string[];
  leetcode_username: string;
  github_username: string;
  streak_days: number;
  total_study_minutes: number;
  is_public: boolean;
}

export interface Roadmap {
  id: string;
  owner_id: string | null;
  parent_roadmap_id: string | null;
  slug: string;
  title: string;
  description: string;
  track: string;
  is_official: boolean;
  is_public: boolean;
  forks_count: number;
  upvotes_count: number;
}

export interface RoadmapNode {
  id: string;
  roadmap_id: string;
  month_index: number;
  phase: string;
  title: string;
  description: string;
  skill_tag: string;
  est_hours: number;
  sort_order: number;
  linked_resource_slugs: string[];
}

export interface ResourceItem {
  id: string;
  owner_id: string | null;
  slug: string | null;
  title: string;
  url: string;
  category: string;
  shelf: string;
  resource_type: ResourceType;
  priority: PriorityLevel;
  total_units: number;
  unit_label: string;
  description: string;
  is_public: boolean;
}

export interface UserResourceProgress {
  id: string;
  user_id: string;
  resource_id: string;
  progress_pct: number;
  completed_units: number;
  visits_count: number;
  resume_note: string;
  resume_seconds: number;
  is_pinned: boolean;
  last_opened_at: string | null;
}

export interface DsaProblem {
  id: string;
  user_id: string;
  title: string;
  platform: 'leetcode' | 'striver' | 'codeforces' | 'gfg' | 'custom';
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  problem_url: string;
  used_hint: boolean;
  time_complexity: string;
  space_complexity: string;
  notes: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_at: string | null;
  solved_at: string;
}

export interface ProjectMilestone {
  label: string;
  done: boolean;
}

export interface PortfolioProject {
  id: string;
  user_id: string;
  title: string;
  window_label: string;
  tech_stack: string[];
  repo_url: string;
  demo_url: string;
  impact_summary: string;
  milestones: ProjectMilestone[];
  is_featured: boolean;
}

export interface Opportunity {
  id: string;
  company: string;
  role_title: string;
  category: 'internship' | 'hackathon' | 'gsoc' | 'nptel' | 'fellowship';
  eligible_years: number[];
  location: string;
  apply_url: string;
  deadline_at: string | null;
  is_india_eligible: boolean;
  is_verified: boolean;
  tags: string[];
}

export interface UserApplication {
  id: string;
  user_id: string;
  opportunity_id: string | null;
  company: string;
  role_title: string;
  status: ApplicationStatus;
  deadline_note: string;
  notes: string;
  updated_at: string;
}

// RPC return rows aligned with 004_security_and_pods.sql
export interface CreateStudyPodResult {
  id: string;
  name: string;
  college_tag: string;
  invite_code: string;
}

export interface JoinPodByCodeResult {
  pod_id: string;
  pod_name: string;
  already_member: boolean;
}

export interface PodMemberRow {
  pod_id: string;
  user_id: string;
  role: 'leader' | 'member';
  full_name: string | null;
  handle: string | null;
  streak_days: number;
  total_study_minutes: number;
}

export interface LogFocusSessionResult {
  streak_days: number;
  total_study_minutes: number;
  last_active_date: string;
}
