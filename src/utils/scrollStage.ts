export type NavScrollStage = 'expanded' | 'compact' | 'hidden';

export const NAV_EXPANDED_MAX_Y = 40;
export const NAV_HIDE_MIN_Y = 140;
export const NAV_DOWN_DELTA_PX = 8;
export const NAV_UP_DELTA_PX = -6;

/**
 * Resolves the floating mobile bottom navigation stage from vertical scroll:
 * - 'expanded': full-size pill near the top of the page.
 * - 'compact': smaller pill when scrolled a little (or immediately on scroll-up).
 * - 'hidden': slowly faded out when scrolled further down.
 */
export function resolveNavScrollStage(params: {
  scrollY: number;
  lastScrollY: number;
  currentStage: NavScrollStage;
}): { stage: NavScrollStage; nextAnchorY: number } {
  const { scrollY, lastScrollY, currentStage } = params;
  const y = Math.max(0, scrollY);
  const delta = y - lastScrollY;

  if (y < NAV_EXPANDED_MAX_Y) {
    return { stage: 'expanded', nextAnchorY: y };
  }

  if (delta >= NAV_DOWN_DELTA_PX) {
    if (y >= NAV_HIDE_MIN_Y) {
      return { stage: 'hidden', nextAnchorY: y };
    }
    return { stage: 'compact', nextAnchorY: y };
  }

  if (delta <= NAV_UP_DELTA_PX) {
    return {
      stage: y < NAV_EXPANDED_MAX_Y + 32 ? 'expanded' : 'compact',
      nextAnchorY: y,
    };
  }

  // Within hysteresis deadzone: keep current stage & anchor so tiny jitter never flickers.
  if (currentStage === 'expanded' && y >= NAV_EXPANDED_MAX_Y + 12) {
    return { stage: 'compact', nextAnchorY: y };
  }

  return { stage: currentStage, nextAnchorY: lastScrollY };
}
