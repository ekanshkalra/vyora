import Link from 'next/link';
import { Compass, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4 py-12">
      <div className="vyora-card-elevated max-w-md w-full p-6 sm:p-8 space-y-5 text-center vyora-enter">
        <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center mx-auto">
          <Compass className="w-5 h-5 text-[var(--accent)]" />
        </div>
        <div className="space-y-1.5">
          <div className="font-mono text-xs text-[var(--text-muted)] tabular-nums">404</div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Page or profile not found
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            The route you requested does not exist or the profile is set to private.
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-1">
          <Link href="/dashboard">
            <Button type="button">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Button>
          </Link>
          <Link href="/">
            <Button type="button" variant="secondary">
              Home
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
