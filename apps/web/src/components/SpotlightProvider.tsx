'use client';

import { useEffect } from 'react';

export function SpotlightProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    function handlePointerMove(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      const card = target?.closest('.card, .card-focal') as HTMLElement | null;
      if (!card) return;

      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    }

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return <>{children}</>;
}
