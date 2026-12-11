'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { Dropdown } from '@/components/ui/Dropdown';
import {
  LayoutDashboard,
  Map,
  BookmarkPlus,
  Terminal,
  Compass,
  FileText,
  Settings,
  LogOut,
  User,
  Search,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Flame
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface NavbarProps {
  handle?: string;
  streakDays?: number;
  pageActions?: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  section: 'Workspace' | 'Career' | 'Account';
  keywords: string;
  icon: LucideIcon;
}

const WORKSPACE_LINKS: NavItem[] = [
  { href: '/dashboard', label: 'Overview', section: 'Workspace', keywords: 'dashboard home kpi analytics', icon: LayoutDashboard },
  { href: '/roadmaps', label: 'Roadmaps', section: 'Workspace', keywords: 'curriculum milestones phases', icon: Map },
  { href: '/dsa', label: 'DSA & SM-2', section: 'Workspace', keywords: 'leetcode github spaced repetition', icon: Terminal },
  { href: '/library', label: 'Library', section: 'Workspace', keywords: 'resources youtube docs watch bar', icon: BookmarkPlus }
];

const CAREER_LINKS: NavItem[] = [
  { href: '/opportunities', label: 'Opportunities', section: 'Career', keywords: 'radar internships pods gsoc nptel', icon: Compass },
  { href: '/resume', label: 'ATS Resume', section: 'Career', keywords: 'latex cv projects export pdf', icon: FileText }
];

const ACCOUNT_LINKS: NavItem[] = [
  { href: '/settings', label: 'Settings', section: 'Account', keywords: 'profile account extension key theme', icon: Settings }
];

const NAV_GROUPS = [
  { title: 'Workspace', items: WORKSPACE_LINKS },
  { title: 'Career', items: CAREER_LINKS },
  { title: 'Account', items: ACCOUNT_LINKS }
];

const ALL_LINKS: NavItem[] = [...WORKSPACE_LINKS, ...CAREER_LINKS, ...ACCOUNT_LINKS];

interface PaletteAction {
  id: string;
  label: string;
  meta: string;
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

export function Navbar({ handle, streakDays, pageActions }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { theme, toggleTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [resolvedHandle, setResolvedHandle] = useState<string | undefined>(handle);
  const [resolvedStreak, setResolvedStreak] = useState<number>(streakDays ?? 0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setResolvedHandle(handle);
  }, [handle]);

  useEffect(() => {
    if (typeof streakDays === 'number') {
      setResolvedStreak(streakDays);
    }
  }, [streakDays]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem('vyora-sidebar-collapsed') === 'true';
      setCollapsed(savedCollapsed);
      document.documentElement.style.setProperty('--sidebar-w', savedCollapsed ? '68px' : '232px');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (handle !== undefined && streakDays !== undefined) return;
    let active = true;

    async function loadIdentity() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active || !session?.user) return;
      const { data } = await supabase
        .from('profiles')
        .select('handle, streak_days')
        .eq('id', session.user.id)
        .single();
      if (!active || !data) return;
      if (handle === undefined && data.handle) setResolvedHandle(data.handle);
      if (streakDays === undefined && typeof data.streak_days === 'number') {
        setResolvedStreak(data.streak_days);
      }
    }

    loadIdentity();
    return () => {
      active = false;
    };
  }, [handle, streakDays, supabase]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vyora-sidebar-collapsed', String(next));
      } catch {
        // Ignore storage errors
      }
      document.documentElement.style.setProperty('--sidebar-w', next ? '68px' : '232px');
      return next;
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }, [router, supabase]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setMobileOpen(false);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setActiveIndex(0);
      const timer = setTimeout(() => searchInputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    }
  }, [paletteOpen]);

  const currentNav = ALL_LINKS.find(item => pathname.startsWith(item.href));

  const paletteActions: PaletteAction[] = useMemo(() => {
    const routeActions: PaletteAction[] = ALL_LINKS.map(item => ({
      id: item.href,
      label: item.label,
      meta: item.section,
      keywords: `${item.label} ${item.section} ${item.keywords} ${item.href}`,
      icon: item.icon,
      run: () => {
        setPaletteOpen(false);
        router.push(item.href);
      }
    }));

    if (resolvedHandle) {
      routeActions.push({
        id: `/u/${resolvedHandle}`,
        label: `Public Profile (@${resolvedHandle})`,
        meta: 'Profile',
        keywords: `public profile share @${resolvedHandle}`,
        icon: User,
        run: () => {
          setPaletteOpen(false);
          router.push(`/u/${resolvedHandle}`);
        }
      });
    }

    routeActions.push(
      {
        id: 'action-theme',
        label: theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode',
        meta: 'Theme',
        keywords: 'theme dark light appearance mode',
        icon: theme === 'light' ? Moon : Sun,
        run: () => {
          toggleTheme();
          setPaletteOpen(false);
        }
      },
      {
        id: 'action-sidebar',
        label: collapsed ? 'Expand Sidebar' : 'Collapse Sidebar',
        meta: 'Shell',
        keywords: 'sidebar collapse expand navigation',
        icon: collapsed ? PanelLeftOpen : PanelLeftClose,
        run: () => {
          toggleCollapsed();
          setPaletteOpen(false);
        }
      },
      {
        id: 'action-signout',
        label: 'Sign Out',
        meta: 'Session',
        keywords: 'logout exit sign out',
        icon: LogOut,
        run: () => {
          setPaletteOpen(false);
          handleSignOut();
        }
      }
    );

    return routeActions;
  }, [collapsed, handleSignOut, resolvedHandle, router, theme, toggleCollapsed, toggleTheme]);

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return paletteActions;
    return paletteActions.filter(
      a => a.label.toLowerCase().includes(q) || a.keywords.toLowerCase().includes(q) || a.meta.toLowerCase().includes(q)
    );
  }, [paletteActions, query]);

  useEffect(() => {
    if (activeIndex >= filteredActions.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, filteredActions.length]);

  function handlePaletteKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredActions.length > 0) setActiveIndex(i => (i + 1) % filteredActions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredActions.length > 0) setActiveIndex(i => (i - 1 + filteredActions.length) % filteredActions.length);
    } else if (e.key === 'Enter' && filteredActions[activeIndex]) {
      e.preventDefault();
      filteredActions[activeIndex].run();
    }
  }

  return (
    <>
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        data-vyora-sidebar="true"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col justify-between bg-[var(--bg-secondary)] border-r border-[var(--border)] transition-[width] duration-200 ease-out print:hidden ${
          collapsed ? 'w-[68px]' : 'w-[232px]'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header */}
          <div
            className={`h-14 border-b border-[var(--border)] flex items-center shrink-0 ${
              collapsed ? 'justify-center px-2' : 'justify-between px-4'
            }`}
          >
            {!collapsed && (
              <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-xs shrink-0">
                  V
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="font-semibold text-sm tracking-tight text-[var(--text-primary)]">VYORA</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">Progress, in motion.</div>
                </div>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="vyora-press p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          {/* Grouped Navigation */}
          <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
            {NAV_GROUPS.map(group => (
              <div key={group.title} className="space-y-1">
                {!collapsed ? (
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                    {group.title}
                  </div>
                ) : (
                  <div className="mx-2 mb-2 border-t border-[var(--border)]" />
                )}
                {group.items.map(({ href, label, icon: Icon }) => {
                  const active = pathname.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      title={collapsed ? label : undefined}
                      className={`vyora-press relative flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                        collapsed ? 'justify-center px-0 py-2' : 'px-2.5 py-2'
                      } ${
                        active
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60 border border-transparent'
                      }`}
                    >
                      {active && !collapsed && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[var(--accent)]"
                        />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer: Theme + Profile Menu */}
        <div className="border-t border-[var(--border)] p-2.5 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className={`vyora-press w-full flex items-center gap-2.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors ${
              collapsed ? 'justify-center py-2' : 'px-2.5 py-2'
            }`}
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
            ) : (
              <Sun className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
            )}
            {!collapsed && <span>{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>}
          </button>

          <div
            className={`flex items-center rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] ${
              collapsed ? 'flex-col gap-1 py-2 px-1' : 'justify-between gap-2 px-2.5 py-2'
            }`}
          >
            <Link
              href={resolvedHandle ? `/u/${resolvedHandle}` : '/settings'}
              title={resolvedHandle ? `View /u/${resolvedHandle}` : 'Account settings'}
              className="flex items-center gap-2 min-w-0 hover:opacity-85 transition-opacity"
            >
              <div className="w-6 h-6 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[11px] font-semibold text-[var(--accent)] shrink-0">
                {resolvedHandle ? resolvedHandle.slice(0, 1).toUpperCase() : <User className="w-3.5 h-3.5" />}
              </div>
              {!collapsed && (
                <div className="min-w-0 leading-tight">
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {resolvedHandle ? `@${resolvedHandle}` : 'Account'}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    <Flame className="w-3 h-3 text-[var(--warning)]" />
                    {resolvedStreak}d streak
                  </div>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="vyora-press p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--error)] hover:bg-[var(--bg-secondary)] transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg-canvas)] print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          {/* Left: Mobile Drawer Trigger + Breadcrumbs */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden vyora-press p-2 -ml-1 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <Link href="/dashboard" className="lg:hidden flex items-center gap-2 shrink-0">
              <div className="w-6 h-6 rounded-md bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-xs">
                V
              </div>
            </Link>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <Link
                href="/dashboard"
                className="font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors hidden sm:inline"
              >
                VYORA
              </Link>
              {currentNav && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] hidden sm:inline shrink-0" />
                  <span className="text-[var(--text-secondary)] hidden sm:inline">{currentNav.section}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] hidden sm:inline shrink-0" />
                  <span className="font-medium text-[var(--text-primary)] truncate">{currentNav.label}</span>
                </>
              )}
            </nav>
          </div>

          {/* Right: Page Actions, Command Palette, Streak & Profile Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            {pageActions}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="vyora-press inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-muted)]">
                ⌘K
              </kbd>
            </button>

            <div className="lg:hidden flex items-center gap-1.5">
              <Dropdown
                trigger={
                  <button
                    type="button"
                    className="vyora-press inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] text-xs font-medium text-[var(--text-primary)]"
                  >
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">{resolvedStreak}d</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  </button>
                }
              >
                {close => (
                  <div className="space-y-0.5 text-xs">
                    {resolvedHandle && (
                      <Link
                        href={`/u/${resolvedHandle}`}
                        onClick={close}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
                      >
                        <User className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>@{resolvedHandle}</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        close();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
                    >
                      {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                      <span>{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>
                    </button>
                    <div className="my-1 border-t border-[var(--border)]" />
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        handleSignOut();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--error)] hover:bg-[var(--error-soft)]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </Dropdown>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/60"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            aria-label="Mobile Navigation"
            className="w-72 max-w-[85vw] h-full bg-[var(--bg-secondary)] border-r border-[var(--border)] flex flex-col justify-between vyora-enter"
            onClick={e => e.stopPropagation()}
          >
            <div>
              <div className="h-14 px-4 border-b border-[var(--border)] flex items-center justify-between">
                <Link href="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
                  <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-xs">
                    V
                  </div>
                  <div className="leading-tight">
                    <div className="font-semibold text-sm text-[var(--text-primary)]">VYORA</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Progress, in motion.</div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="p-3 space-y-5 overflow-y-auto">
                {NAV_GROUPS.map(group => (
                  <div key={group.title} className="space-y-1">
                    <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                      {group.title}
                    </div>
                    {group.items.map(({ href, label, icon: Icon }) => {
                      const active = pathname.startsWith(href);
                      return (
                        <Link
                          key={href}
                          href={href}
                          onClick={() => setMobileOpen(false)}
                          className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                            active
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                          }`}
                        >
                          {active && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[var(--accent)]" />
                          )}
                          <Icon className={`w-4 h-4 ${active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} />
                          <span>{label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>

            <div className="p-3 border-t border-[var(--border)] space-y-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border)]"
              >
                <span className="flex items-center gap-2">
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  {theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[var(--error)] hover:bg-[var(--error-soft)] border border-[var(--border)]"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Command Palette (⌘K) */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/60"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            className="w-full max-w-lg rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] overflow-hidden vyora-enter"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <input
                ref={searchInputRef}
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handlePaletteKeyDown}
                placeholder="Search pages, profile, or theme actions..."
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close command palette"
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filteredActions.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching routes or commands found.
                </div>
              ) : (
                filteredActions.map((item, idx) => {
                  const Icon = item.icon;
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.run}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                        selected
                          ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} />
                        <span className="font-medium truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-[var(--text-muted)]">{item.meta}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--bg-secondary)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>↑↓ navigate · ↵ select</span>
              <span>ESC close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
