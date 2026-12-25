import { useEffect, useState } from 'react';

export function useExitPresence(
  open: boolean,
  durationMs = 300,
): { present: boolean; closing: boolean } {
  const [present, setPresent] = useState(open);

  useEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    if (!present) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia) &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setPresent(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setPresent(false);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, present, durationMs]);

  return {
    present: open || present,
    closing: !open && present,
  };
}
