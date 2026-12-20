'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/components/app-provider';

/** Start once per active visit; prefetching and catalog refreshes never choose another result. */
export function useAutoRoll(href: string, roll: () => void, ready = true) {
  const pathname = usePathname();
  const { catalogLoading, rollRequest, spinSettingsReady } = useApp();
  const started = useRef<string | null>(null);
  const requestId = rollRequest?.href === href ? rollRequest.id : null;
  const path = href.split(/[?#]/)[0];
  useEffect(() => {
    if (
      !ready ||
      !spinSettingsReady ||
      catalogLoading ||
      pathname !== path ||
      window.location.pathname !== path
    )
      return;
    if (requestId === null && started.current !== null) return;
    const visit = `${href}:${requestId ?? 'direct'}`;
    if (started.current === visit) return;
    started.current = visit;
    roll();
  }, [catalogLoading, href, path, pathname, requestId, ready, spinSettingsReady, roll]);
}
