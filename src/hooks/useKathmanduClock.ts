import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { KathmanduDateTime } from '../types/calendar';
import { getKathmanduDateTime } from '../utils/bsCalendar';
import { hasKathmanduMinuteChanged } from '../utils/navigationStack';

export interface KathmanduClockController {
  nowKtm: KathmanduDateTime;
  nowKtmRef: MutableRefObject<KathmanduDateTime>;
  refreshNowKtm: () => KathmanduDateTime;
}

export function useKathmanduClock(): KathmanduClockController {
  const [nowKtm, setNowKtm] = useState<KathmanduDateTime>(() => getKathmanduDateTime());
  const nowKtmRef = useRef<KathmanduDateTime>(nowKtm);
  nowKtmRef.current = nowKtm;

  const refreshNowKtm = useCallback((): KathmanduDateTime => {
    const fresh = getKathmanduDateTime();
    setNowKtm((prev) => (hasKathmanduMinuteChanged(prev, fresh) ? fresh : prev));
    return fresh;
  }, []);

  // Refresh Kathmandu clock every 30s while visible; pause polling & animations when backgrounded
  useEffect(() => {
    let interval: number | null = null;

    const startPolling = () => {
      if (interval !== null) return;
      interval = window.setInterval(refreshNowKtm, 30_000);
    };

    const stopPolling = () => {
      if (interval !== null) {
        window.clearInterval(interval);
        interval = null;
      }
    };

    const syncVisibility = () => {
      const isHidden = document.visibilityState === 'hidden';
      document.documentElement.classList.toggle('app-hidden', isHidden);
      if (isHidden) {
        stopPolling();
      } else {
        refreshNowKtm();
        startPolling();
      }
    };

    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      stopPolling();
      document.documentElement.classList.remove('app-hidden');
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [refreshNowKtm]);

  return { nowKtm, nowKtmRef, refreshNowKtm };
}
