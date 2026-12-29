import { useLayoutEffect, type RefObject } from 'react';
import { prefersReducedMotion } from '../utils/motion';
import { computeCardScrollBlur } from '../utils/scrollBlur';

/**
 * Computes and writes scroll-linked blur/opacity/scale CSS variables synchronously
 * onto all `[data-scroll-blur-card="true"]` items inside `root`.
 */
export function applyScrollBlurNow(root: HTMLElement | null): void {
  if (!root || typeof window === 'undefined') return;
  const cards = root.querySelectorAll<HTMLElement>('[data-scroll-blur-card="true"]');
  if (cards.length === 0) return;

  if (prefersReducedMotion()) {
    for (const el of cards) {
      el.style.removeProperty('--sb-blur');
      el.style.removeProperty('--sb-opacity');
      el.style.removeProperty('--sb-scale');
    }
    return;
  }

  const vh = window.innerHeight;
  const headerEl = document.querySelector('header');
  const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 54;
  const bottomInset = window.innerWidth >= 768 ? 24 : 76;

  for (const el of cards) {
    if (el.dataset.removing === 'true') continue;
    const rect = el.getBoundingClientRect();
    if (rect.bottom < -180 || rect.top > vh + 180) continue;

    const isPast = el.dataset.past === 'true';
    const { blurPx, opacity, scale } = computeCardScrollBlur({
      cardTop: rect.top,
      cardBottom: rect.bottom,
      viewportHeight: vh,
      headerHeight,
      bottomInset,
      isPast,
    });

    el.style.setProperty('--sb-blur', `${blurPx}px`);
    el.style.setProperty('--sb-opacity', String(opacity));
    el.style.setProperty('--sb-scale', String(scale));
  }
}

/**
 * Applies smooth 60fps scroll-linked blur, opacity, and subtle depth scaling
 * directly via CSS custom properties on `[data-scroll-blur-card="true"]` items
 * inside `containerRef`. Runs synchronously in `useLayoutEffect` so initial
 * frame blur is exact with zero flash, and never re-renders React on scroll.
 */
export function useScrollBlurCards(
  containerRef: RefObject<HTMLElement | null>,
  depsKey: string | number,
): void {
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || typeof window === 'undefined') return;

    let rafId = 0;

    const run = () => {
      rafId = 0;
      applyScrollBlurNow(root);
    };

    const schedule = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(run);
      }
    };

    // Synchronous first pass before browser paint.
    applyScrollBlurNow(root);
    const initTimer = window.setTimeout(schedule, 80);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.clearTimeout(initTimer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [containerRef, depsKey]);
}
