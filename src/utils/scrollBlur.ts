export interface CardScrollBlurInput {
  cardTop: number;
  cardBottom: number;
  viewportHeight: number;
  headerHeight?: number;
  bottomInset?: number;
  isPast?: boolean;
}

export interface CardScrollBlurResult {
  /** Blur radius in px (0 = razor sharp). */
  blurPx: number;
  /** Opacity between 0.32 and 1. */
  opacity: number;
  /** Scale between 0.965 and 1. */
  scale: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Pure math for scroll-linked card blur, opacity, and subtle depth scaling.
 * - Normal cards stay sharp across the main reading viewport and gently blur
 *   as they exit under the top header or enter from below the bottom fold.
 * - Past holiday cards start softly blurred & dimmed above/near the fold and
 *   gradually come into sharp focus only as the user scrolls them deep into
 *   the reading zone.
 */
export function computeCardScrollBlur({
  cardTop,
  cardBottom,
  viewportHeight,
  headerHeight = 68,
  bottomInset = 72,
  isPast = false,
}: CardScrollBlurInput): CardScrollBlurResult {
  const safeVh = Math.max(240, viewportHeight);
  const centerY = (cardTop + cardBottom) / 2;
  const cardHeight = Math.max(1, cardBottom - cardTop);

  // Subtle entrance/exit blur at viewport boundaries for all cards.
  const topFadeEnd = headerHeight + 8;
  const topFadeStart = headerHeight - Math.min(cardHeight * 0.75, 96);
  const bottomFadeStart = safeVh - bottomInset + 24;
  const bottomFadeEnd = safeVh + Math.min(cardHeight * 0.55, 84);

  let edgeBlur = 0;
  let edgeOpacity = 1;
  let edgeScale = 1;

  if (cardBottom < topFadeEnd) {
    const progress = clamp((topFadeEnd - cardBottom) / Math.max(1, topFadeEnd - topFadeStart), 0, 1);
    const eased = smoothstep(progress);
    edgeBlur = eased * 5.2;
    edgeOpacity = 1 - eased * 0.48;
    edgeScale = 1 - eased * 0.028;
  } else if (cardTop > bottomFadeStart) {
    const progress = clamp(
      (cardTop - bottomFadeStart) / Math.max(1, bottomFadeEnd - bottomFadeStart),
      0,
      1,
    );
    const eased = smoothstep(progress);
    edgeBlur = eased * 3.8;
    edgeOpacity = 1 - eased * 0.34;
    edgeScale = 1 - eased * 0.022;
  }

  if (!isPast) {
    return {
      blurPx: Number(edgeBlur.toFixed(2)),
      opacity: Number(clamp(edgeOpacity, 0.36, 1).toFixed(3)),
      scale: Number(clamp(edgeScale, 0.965, 1).toFixed(4)),
    };
  }

  // Past holiday cards remain softly blurred near the upper edge above the
  // upcoming holiday, then gradually clarify as the user scrolls them into view.
  const clearStartY = headerHeight + 36;
  const clearFullY = Math.max(clearStartY + 110, safeVh * 0.46);
  const revealT = smoothstep((centerY - clearStartY) / Math.max(1, clearFullY - clearStartY));

  const pastRestingBlur = (1 - revealT) * 4.4;
  const pastRestingOpacity = 0.44 + revealT * 0.56;
  const pastRestingScale = 0.976 + revealT * 0.024;

  const finalBlur = Math.max(edgeBlur, pastRestingBlur);
  const finalOpacity = Math.min(edgeOpacity, pastRestingOpacity);
  const finalScale = Math.min(edgeScale, pastRestingScale);

  return {
    blurPx: Number(clamp(finalBlur, 0, 6).toFixed(2)),
    opacity: Number(clamp(finalOpacity, 0.32, 1).toFixed(3)),
    scale: Number(clamp(finalScale, 0.965, 1).toFixed(4)),
  };
}
