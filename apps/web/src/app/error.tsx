'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4 py-12">
      <div className="vyora-card-elevated max-w-md w-full p-6 sm:p-8 space-y-5 text-center vyora-enter">
        <div className="w-11 h-11 rounded-xl bg-[var(--error-soft)] border border-[var(--error)]/30 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-5 h-5 text-[var(--error)]" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Something went wrong
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {error.message || 'An unexpected error interrupted this view. You can retry or return to the overview.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Button type="button" onClick={reset}>
            <RotateCcw className="w-3.5 h-3.5" /> Try again
          </Button>
          <Link href="/dashboard">
            <Button type="button" variant="secondary">
              <ArrowLeft className="w-3.5 h-3.5" /> Overview
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
