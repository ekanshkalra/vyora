type ProgressTone = 'accent' | 'success' | 'info' | 'warning';

const TONE_CLASSES: Record<ProgressTone, string> = {
  accent: 'bg-[var(--accent)]',
  success: 'bg-[var(--success)]',
  info: 'bg-[var(--accent-secondary)]',
  warning: 'bg-[var(--warning)]'
};

export function ProgressBar({
  value,
  tone = 'accent',
  height = 'sm',
  className = ''
}: {
  value: number;
  tone?: ProgressTone;
  height?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const hClass = height === 'xs' ? 'h-1' : height === 'md' ? 'h-2' : 'h-1.5';

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full rounded-full bg-[var(--bg-elevated)] border border-[var(--border)]/60 overflow-hidden ${hClass} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${TONE_CLASSES[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
