import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import type { HapticIntensity } from '../types/calendar';

export type VibrationPattern = number | number[];
export type HapticRole = 'light' | 'selection' | 'confirm' | 'success' | 'error' | 'test';

export const MIN_HAPTIC_INTERVAL_MS = 65;
export const IMPORTANT_HAPTIC_DEDUPE_MS = 24;

let lastHapticFiredAtMs = 0;
let runtimeHapticsConfig: { enabled: boolean; intensity: HapticIntensity } = {
  enabled: true,
  intensity: 'medium',
};

/** Keeps module-level defaults synchronized with the user's live Preferences. */
export function configureHaptics(enabled: boolean, intensity: HapticIntensity): void {
  runtimeHapticsConfig = { enabled, intensity };
}

function resolveArgs(
  enabled?: boolean,
  intensity?: HapticIntensity,
): { enabled: boolean; intensity: HapticIntensity } {
  return {
    enabled: enabled ?? runtimeHapticsConfig.enabled,
    intensity: intensity ?? runtimeHapticsConfig.intensity,
  };
}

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

/**
 * Semantic cooldown resolver:
 * - Light/selection feedback uses the full 65ms rate-limit so rapid drags/scrolls never buzz repeatedly.
 * - Semantic confirmations/outcomes (confirm/success/error/test) only dedupe accidental same-frame triggers (24ms).
 */
export function shouldFireHapticForRole(
  role: HapticRole,
  nowMs: number,
  lastFiredAtMs: number,
): boolean {
  if (role === 'test') return true;
  const interval =
    role === 'light' || role === 'selection'
      ? MIN_HAPTIC_INTERVAL_MS
      : IMPORTANT_HAPTIC_DEDUPE_MS;
  return shouldFireHaptic(nowMs, lastFiredAtMs, interval);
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

export function resolveImpactStyle(intensity: HapticIntensity): ImpactStyle {
  if (intensity === 'light') return ImpactStyle.Light;
  if (intensity === 'strong') return ImpactStyle.Heavy;
  return ImpactStyle.Medium;
}

export function resolveMsForIntensity(baseMs: number, intensity: HapticIntensity): number {
  if (intensity === 'light') return Math.max(4, Math.round(baseMs * 0.65));
  if (intensity === 'strong') return Math.round(baseMs * 1.6);
  return baseMs;
}

/** Pure WebView vibration pattern resolver for every haptic feedback tier. */
export function resolveHapticVibrationPattern(
  role: HapticRole,
  intensity: HapticIntensity,
): VibrationPattern {
  switch (role) {
    case 'selection':
      return resolveMsForIntensity(6, intensity);
    case 'light':
      return resolveMsForIntensity(9, intensity);
    case 'confirm':
      return resolveMsForIntensity(14, intensity);
    case 'test':
      return resolveMsForIntensity(12, intensity);
    case 'success': {
      const ms = resolveMsForIntensity(10, intensity);
      return [ms, 30, ms];
    }
    case 'error': {
      const ms = resolveMsForIntensity(14, intensity);
      return [ms, 42, ms, 42, Math.round(ms * 1.15)];
    }
  }
}

async function runHaptic(
  role: HapticRole,
  enabled: boolean,
  nativeAction: () => Promise<unknown>,
  fallback: VibrationPattern,
): Promise<void> {
  if (!enabled) return;

  const now = nowTimestampMs();
  if (!shouldFireHapticForRole(role, now, lastHapticFiredAtMs)) {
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

/** Subtle selection tick for navigation switches, filters, and pickers. */
export function triggerHapticSelection(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  void runHaptic(
    'selection',
    cfg.enabled,
    () => Haptics.selectionChanged(),
    resolveHapticVibrationPattern('selection', cfg.intensity),
  );
}

/** Light tactile tick for ordinary date taps, sheets, and subtle controls. */
export function triggerHapticLight(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  const style = cfg.intensity === 'strong' ? ImpactStyle.Medium : ImpactStyle.Light;
  void runHaptic(
    'light',
    cfg.enabled,
    () => Haptics.impact({ style }),
    resolveHapticVibrationPattern('light', cfg.intensity),
  );
}

/** Firmer confirmation feedback for important or destructive actions (delete, replace, unlink). */
export function triggerHapticConfirm(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  const style = cfg.intensity === 'light' ? ImpactStyle.Light : ImpactStyle.Medium;
  void runHaptic(
    'confirm',
    cfg.enabled,
    () => Haptics.impact({ style }),
    resolveHapticVibrationPattern('confirm', cfg.intensity),
  );
}

/** Crisp positive feedback for saved items, completions, restores, and sync success. */
export function triggerHapticSuccess(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  void runHaptic(
    'success',
    cfg.enabled,
    () =>
      cfg.intensity === 'light'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : Haptics.notification({ type: NotificationType.Success }),
    resolveHapticVibrationPattern('success', cfg.intensity),
  );
}

/** Distinct double/triple feedback for validation errors, denied permissions, or failed ops. */
export function triggerHapticError(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  void runHaptic(
    'error',
    cfg.enabled,
    () => Haptics.notification({ type: NotificationType.Error }),
    resolveHapticVibrationPattern('error', cfg.intensity),
  );
}

/** Explicit test action exposed in Settings. */
export function triggerHapticTest(
  enabled?: boolean,
  intensity?: HapticIntensity,
): void {
  const cfg = resolveArgs(enabled, intensity);
  void runHaptic(
    'test',
    cfg.enabled,
    () => Haptics.impact({ style: resolveImpactStyle(cfg.intensity) }),
    resolveHapticVibrationPattern('test', cfg.intensity),
  );
}
