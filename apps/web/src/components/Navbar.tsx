'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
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
  X
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface NavbarProps {
  handle?: string;
  streakDays?: number;
}

interface NavItem {
  href: string;
  label: string;
  section: 'Workspace' | 'Career';
  keywords: string;
  icon: LucideIcon;
}

const WORKSPACE_LINKS: NavItem[] = [
  { href: '/dashboard', label: 'Overview', section: 'Workspace', keywords: 'dashboard home kpi', icon: LayoutDashboard },
  { href: '/roadmaps', label: 'Roadmap', section: 'Workspace', keywords: 'nodes curriculum months', icon: Map },
  { href: '/dsa', label: 'DSA & SM-2', section: 'Workspace', keywords: 'leetcode spaced repetition queue', icon: Terminal },
  { href: '/library', label: 'Library', section: 'Workspace', keywords: 'resources youtube docs watch bar', icon: BookmarkPlus }
];

const CAREER_LINKS: NavItem[] = [
  { href: '/opportunities', label: 'Opportunities', section: 'Career', keywords: 'radar internships pods gsoc nptel', icon: Compass },
  { href: '/resume', label: 'ATS Resume', section: 'Career', keywords: 'latex cv projects export', icon: FileText },
  { href: '/settings', label: 'Settings', section: 'Career', keywords: 'profile account extension key', icon: Settings }
];

const ALL_LINKS: NavItem[] = [...WORKSPACE_LINKS, ...CAREER_LINKS];

interface PaletteAction {
  id: string;
  label: string;
  meta: string;
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

export function Navbar({ handle, streakDays }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [collapsed, setCollapsed] = useState(false);
  const [isLight, setIsLight] = useState(false);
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
    try {
      const savedCollapsed = localStorage.getItem('vyora-sidebar-collapsed') === 'true';
      setCollapsed(savedCollapsed);
      document.documentElement.style.setProperty('--sidebar-w', savedCollapsed ? '68px' : '224px');

      const lightActive = document.documentElement.classList.contains('light');
      setIsLight(lightActive);
    } catch {
      // Ignore storage access failures
    }
  }, []);

  useEffect(() => {
    if (handle !== undefined && streakDays !== undefined) return;
    let active = true;

    async function loadFooterIdentity() {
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

    loadFooterIdentity();
    return () => {
      active = false;
    };
  }, [handle, streakDays, supabase]);

  function toggleCollapsed() {
    setCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vyora-sidebar-collapsed', String(next));
      } catch {
        // Ignore storage errors
      }
      document.documentElement.style.setProperty('--sidebar-w', next ? '68px' : '224px');
      return next;
    });
  }

  function toggleTheme() {
    setIsLight(prev => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('light');
        document.documentElement.classList.remove('dark');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      }
      try {
        localStorage.setItem('vyora-theme', next ? 'light' : 'dark');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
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
    const navActions: PaletteAction[] = ALL_LINKS.map(item => ({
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
      navActions.push({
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

    navActions.push(
      {
        id: 'action-theme',
        label: isLight ? 'Switch to Obsidian Dark' : 'Switch to Paper Light',
        meta: 'Theme',
        keywords: 'theme dark light obsidian paper appearance',
        icon: isLight ? Moon : Sun,
        run: () => {
          toggleTheme();
          setPaletteOpen(false);
        }
      },
      {
        id: 'action-sidebar',
        label: collapsed ? 'Expand Sidebar' : 'Collapse Sidebar',
        meta: 'Layout',
        keywords: 'sidebar collapse expand rail',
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

    return navActions;
  }, [collapsed, isLight, resolvedHandle, router]);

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
      if (filteredActions.length > 0) {
        setActiveIndex(i => (i + 1) % filteredActions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredActions.length > 0) {
        setActiveIndex(i => (i - 1 + filteredActions.length) % filteredActions.length);
      }
    } else if (e.key === 'Enter' && filteredActions[activeIndex]) {
      e.preventDefault();
      filteredActions[activeIndex].run();
    }
  }

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        data-vyora-sidebar="true"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col justify-between bg-[var(--bg-sidebar)] border-r border-[var(--border)] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[224px]'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand + Collapse Toggle */}
          <div className={`h-14 border-b border-[var(--border)] flex items-center shrink-0 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
            {!collapsed && (
              <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-[8px] bg-[var(--focal-bg)] text-[var(--focal-ink)] flex items-center justify-center font-display font-bold text-xs shrink-0">
                  V
                </div>
                <div className="leading-tight truncate">
                  <div className="font-display font-bold text-[15px] tracking-tight text-[var(--text-1)]">VYORA</div>
                </div>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="press p-1.5 rounded-lg text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--bg-surface-2)] transition-colors"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          {/* Grouped Nav Links */}
          <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
            {[
              { title: 'Workspace', items: WORKSPACE_LINKS },
              { title: 'Career', items: CAREER_LINKS }
            ].map(group => (
              <div key={group.title} className="space-y-1">
                {!collapsed ? (
                  <div className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-[0.1em] text-[var(--text-3)]">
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
                      className={`press flex items-center gap-2.5 rounded-[10px] text-[13px] font-medium transition-colors ${
                        collapsed ? 'justify-center px-0 py-2.5' : 'px-2.5 py-2'
                      } ${
                        active
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-1)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--bg-surface-2)]/60 border border-transparent'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate flex-1">{label}</span>}
                      {!collapsed && active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer: Theme Toggle + User Profile */}
        <div className="border-t border-[var(--border)] p-2.5 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={isLight ? 'Switch to Obsidian Dark' : 'Switch to Paper Light'}
            className={`press w-full flex items-center gap-2.5 rounded-[10px] text-xs font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--bg-surface-2)] transition-colors ${
              collapsed ? 'justify-center py-2.5' : 'px-2.5 py-2'
            }`}
          >
            {isLight ? <Moon className="w-4 h-4 shrink-0" /> : <Sun className="w-4 h-4 shrink-0" />}
            {!collapsed && <span>{isLight ? 'Obsidian Dark' : 'Paper Light'}</span>}
          </button>

          <div
            className={`flex items-center rounded-[10px] bg-[var(--bg-surface-2)] border border-[var(--border)] ${
              collapsed ? 'flex-col gap-1 py-2 px-1' : 'justify-between gap-2 px-2.5 py-2'
            }`}
          >
            <Link
              href={resolvedHandle ? `/u/${resolvedHandle}` : '/settings'}
              title={resolvedHandle ? `@${resolvedHandle}` : 'Profile'}
              className="flex items-center gap-2 min-w-0 text-[var(--text-1)] hover:opacity-80 transition-opacity"
            >
              <div className="w-6 h-6 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5 text-[var(--text-2)]" />
              </div>
              {!collapsed && (
                <div className="min-w-0 leading-tight">
                  <div className="text-xs font-medium text-[var(--text-1)] truncate">
                    {resolvedHandle ? `@${resolvedHandle}` : 'Account'}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-mono-tabular text-[var(--text-3)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />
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
              className="press p-1.5 rounded-lg text-[var(--text-3)] hover:text-[var(--signal)] hover:bg-[var(--bg-surface)] transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Compact Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg-canvas)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
          {/* Left: Mobile Logo + Breadcrumbs */}
          <div className="flex items-center gap-2 min-w-0">
            <Link href="/dashboard" className="lg:hidden flex items-center gap-2 shrink-0">
              <div className="w-7 h-7 rounded-[8px] bg-[var(--focal-bg)] text-[var(--focal-ink)] flex items-center justify-center font-display font-bold text-xs">
                V
              </div>
            </Link>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <Link href="/dashboard" className="font-mono text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors hidden sm:inline">
                VYORA
              </Link>
              {currentNav && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-3)] hidden sm:inline shrink-0" />
                  <span className="text-[var(--text-2)] hidden sm:inline">{currentNav.section}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-3)] hidden sm:inline shrink-0" />
                  <span className="font-medium text-[var(--text-1)] truncate">{currentNav.label}</span>
                </>
              )}
            </nav>
          </div>

          {/* Right: ⌘K Trigger + Mobile Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="press inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[var(--text-3)]" />
              <span className="hidden sm:inline">Jump to...</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-3)]">
                ⌘K
              </kbd>
            </button>

            <span className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-mono-tabular text-[var(--text-2)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />
              {resolvedStreak}d
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              title={isLight ? 'Obsidian Dark' : 'Paper Light'}
              aria-label="Toggle theme"
              className="lg:hidden press p-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-2)] hover:text-[var(--text-1)]"
            >
              {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {resolvedHandle && (
              <Link
                href={`/u/${resolvedHandle}`}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-mono text-[var(--text-1)]"
              >
                @{resolvedHandle}
              </Link>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="lg:hidden press p-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-2)] hover:text-[var(--signal)]"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile / Split-Screen Horizontal-Scroll Tabs */}
        <nav className="lg:hidden flex items-center gap-1 overflow-x-auto border-t border-[var(--border)] bg-[var(--bg-sidebar)] px-4 py-2">
          {ALL_LINKS.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[var(--bg-surface-2)] text-[var(--text-1)] border-[var(--border-strong)]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)] border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* ⌘K Command Palette Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/60"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick Jump Command Palette"
            className="w-full max-w-lg rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--text-3)] shrink-0" />
              <input
                ref={searchInputRef}
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handlePaletteKeyDown}
                placeholder="Jump to page or run action..."
                className="w-full bg-transparent text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close command palette"
                className="p-1 rounded text-[var(--text-3)] hover:text-[var(--text-1)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filteredActions.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[var(--text-3)]">
                  No matching commands.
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
                      className={`group w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left text-xs transition-colors ${
                        selected
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-1)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-2)] hover:text-[var(--text-1)] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0 text-[var(--text-2)]" />
                        <span className="font-medium truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-3)]">
                          {item.meta}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-3)] arrow-shift" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--bg-surface-2)] flex items-center justify-between text-[11px] font-mono text-[var(--text-3)]">
              <span>↑↓ navigate · ↵ select</span>
              <span>ESC close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
