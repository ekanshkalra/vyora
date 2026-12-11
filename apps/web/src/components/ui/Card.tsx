import type { HTMLAttributes } from 'react';

export function Card({
  elevated = false,
  interactive = false,
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { elevated?: boolean; interactive?: boolean }) {
  return (
    <div
      className={`${elevated ? 'vyora-card-elevated' : 'vyora-card'} ${
        interactive ? 'vyora-card-interactive' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className = '', children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2 className={`text-sm font-semibold text-[var(--text-primary)] tracking-tight ${className}`} {...props}>
      {children}
    </h2>
  );
}

export function CardDescription({ className = '', children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-xs text-[var(--text-secondary)] mt-0.5 ${className}`} {...props}>
      {children}
    </p>
  );
}
