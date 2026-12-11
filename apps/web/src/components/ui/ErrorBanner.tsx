'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function ErrorBanner({
  title = 'Failed to load data',
  message,
  onRetry
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[var(--error-soft)] border border-[var(--error)]/30 text-xs"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 text-[var(--error)] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="font-semibold text-[var(--text-primary)]">{title}</div>
          <div className="text-[var(--text-secondary)] mt-0.5 break-words">{message}</div>
        </div>
      </div>
      {onRetry && (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry} className="shrink-0 self-start sm:self-center">
          <RotateCcw className="w-3.5 h-3.5" /> Retry
        </Button>
      )}
    </div>
  );
}
