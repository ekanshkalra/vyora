'use client';

import { useState } from 'react';

export function Tooltip({
  content,
  children
}: {
  content: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-50 px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap"
        >
          {content}
        </span>
      )}
    </span>
  );
}
