import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import type { HapticIntensity } from '../types/calendar';

type VibrationPattern = number | number[];

export const MIN_HAPTIC_INTERVAL_MS = 65;

let lastHapticFiredAtMs = 0;

function nowTimestampMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/** Pure cooldown check used to avoid repeated haptic pulses across animation frames. */
export function shouldFireHaptic(
  nowMs: number,
  lastFiredAtMs: number,
  minIntervalMs: number = MIN_HAPTIC_INTERVAL_MS,
): boolean {
  if (lastFiredAtMs <= 0) return true;
  return nowMs - lastFiredAtMs >= minIntervalMs;
}

function canUseNativeHaptics(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics');
  } catch {
    return false;
  }
}

function vibrateFallback(pattern: VibrationPattern): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Device/browser may block vibration; haptics are always best-effort.
  }
}

function resolveImpactStyle(intensity: HapticIntensity): ImpactStyle {
  if (intensity === 'light') return ImpactStyle.Light;
  if (intensity === 'strong') return ImpactStyle.Heavy;
  return ImpactStyle.Medium;
}

function resolveMsForIntensity(baseMs: number, intensity: HapticIntensity): number {
  if (intensity === 'light') return Math.max(4, Math.round(baseMs * 0.65));
  if (intensity === 'strong') return Math.round(baseMs * 1.6);
  return baseMs;
}

async function runHaptic(
  enabled: boolean,
  nativeAction: () => Promise<unknown>,
  fallback: VibrationPattern,
  options?: { bypassCooldown?: boolean },
): Promise<void> {
  if (!enabled) return;

  const now = nowTimestampMs();
  if (!options?.bypassCooldown && !shouldFireHaptic(now, lastHapticFiredAtMs)) {
    return;
  }
  lastHapticFiredAtMs = now;

  if (canUseNativeHaptics()) {
    try {
      await nativeAction();
      return;
    } catch {
      // Fall through to the WebView vibration fallback.
    }
  }

  vibrateFallback(fallback);
}

/** Tactile tick for date selection, sheets and subtle controls. */
export function triggerHapticLight(
  enabled: boolean,
  intensity: HapticIntensity = 'medium',
): void {
  const style = intensity === 'strong' ? ImpactStyle.Medium : ImpactStyle.Light;
  void runHaptic(
    enabled,
    () => Haptics.impact({ style }),
    resolveMsForIntensity(9, intensity),
  );
}

/** Selection tick for navigation and picker changes. */
export function triggerHapticSelection(
  enabled: boolean,
  intensity: HapticIntensity = 'medium',
): void {
  void runHaptic(
    enabled,
    () => Haptics.selectionChanged(),
    resolveMsForIntensity(6, intensity),
  );
}

/** Crisp confirmation for a successfully saved item. */
export function triggerHapticSuccess(
  enabled: boolean,
  intensity: HapticIntensity = 'medium',
): void {
  const ms = resolveMsForIntensity(10, intensity);
  void runHaptic(
    enabled,
    () =>
      intensity === 'light'
        ? Haptics.impact({ style: resolveImpactStyle('light') })
        : Haptics.notification({ type: NotificationType.Success }),
    [ms, 30, ms],
  );
}

/** Explicit test action exposed in Settings. */
export function triggerHapticTest(
  enabled: boolean,
  intensity: HapticIntensity = 'medium',
): void {
  const ms = resolveMsForIntensity(12, intensity);
  void runHaptic(
    enabled,
    () => Haptics.impact({ style: resolveImpactStyle(intensity) }),
    ms,
    { bypassCooldown: true },
  );
}
