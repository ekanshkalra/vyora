export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`rounded-lg bg-[var(--bg-elevated)] animate-pulse ${className}`} />;
}
