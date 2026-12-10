'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  LayoutDashboard, Map, BookmarkPlus, Terminal, Compass, FileText, LogOut, User, Settings
} from 'lucide-react';

interface NavbarProps {
  handle?: string;
  streakDays?: number;
}

const LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/roadmaps', label: 'Roadmaps', icon: Map },
  { href: '/library', label: 'My Library', icon: BookmarkPlus },
  { href: '/dsa', label: 'DSA Queue', icon: Terminal },
  { href: '/opportunities', label: 'Radar & Pods', icon: Compass },
  { href: '/resume', label: 'Resume', icon: FileText }
];

export function Navbar({ handle, streakDays = 0 }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b14]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center font-black text-slate-950 text-sm">
            V
          </div>
          <div className="leading-tight">
            <div className="font-extrabold tracking-tight text-white text-base">VYORA</div>
            <div className="text-[10px] text-emerald-400 font-medium">Progress, in motion.</div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto min-w-0">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition shrink-0 whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            {streakDays}d streak
          </span>
          {handle && (
            <Link
              href={`/u/${handle}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              <User className="w-3.5 h-3.5 text-emerald-400" /> @{handle}
            </Link>
          )}
          <Link
            href="/settings"
            title="Profile & Settings"
            aria-label="Profile & Settings"
            className={`p-2 rounded-xl transition ${
              pathname.startsWith('/settings')
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
