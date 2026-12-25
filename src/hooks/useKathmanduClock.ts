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

  // Refresh Kathmandu clock every 30s & on focus — only re-render when date/minute changes
  useEffect(() => {
    const interval = window.setInterval(refreshNowKtm, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshNowKtm();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshNowKtm]);

  return { nowKtm, nowKtmRef, refreshNowKtm };
}
