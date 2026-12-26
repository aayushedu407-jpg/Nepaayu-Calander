import { useEffect, useRef, type ReactNode } from 'react';

interface CollapsingPageHeaderProps {
  /** Compact title displayed inside the sticky top header once scrolled past this heading. */
  compactTitle: string;
  /** Callback invoked when the large heading scrolls out of view (or returns). */
  onCollapseChange?: (title: string | null) => void;
  className?: string;
  children: ReactNode;
}

/**
 * Sentinel wrapper for large screen titles on Birthdays, Holidays, Alerts,
 * Settings, and Year Overview. Reports scroll collapse cleanly so the sticky
 * Header can cross-fade the compact screen title into place with zero jitter.
 */
export function CollapsingPageHeader({
  compactTitle,
  onCollapseChange,
  className = '',
  children,
}: CollapsingPageHeaderProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCollapseChange);
  callbackRef.current = onCollapseChange;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof window === 'undefined') return;

    let lastCollapsed = false;
    const notify = (collapsed: boolean) => {
      if (collapsed === lastCollapsed) return;
      lastCollapsed = collapsed;
      callbackRef.current?.(collapsed ? compactTitle : null);
    };

    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const isAbove = !entry.isIntersecting && entry.boundingClientRect.bottom <= 68;
          notify(isAbove);
        },
        {
          root: null,
          rootMargin: '-56px 0px 0px 0px',
          threshold: [0, 0.25, 1],
        },
      );
      observer.observe(el);
      return () => {
        observer.disconnect();
        callbackRef.current?.(null);
      };
    }

    const onScroll = () => {
      const rect = el.getBoundingClientRect();
      notify(rect.bottom <= 64);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      callbackRef.current?.(null);
    };
  }, [compactTitle]);

  return (
    <div ref={sentinelRef} className={className}>
      {children}
    </div>
  );
}
