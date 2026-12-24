import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

type VibrationPattern = number | number[];

function canUseNativeHaptics(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics');
  } catch {
    return false;
  }
}

/**
 * Android WebView fallback matters because some Capacitor builds expose the
 * Vibration API even when the native Haptics bridge has not registered.
 * Keep the fallback short so it feels like a tap, not a notification buzz.
 */
function vibrateFallback(pattern: VibrationPattern): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Device/browser may block vibration; haptics are always best-effort.
  }
}

async function runHaptic(
  enabled: boolean,
  nativeAction: () => Promise<unknown>,
  fallback: VibrationPattern,
): Promise<void> {
  if (!enabled) return;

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

/** Light tactile tick for date selection, sheets and subtle controls. */
export function triggerHapticLight(enabled: boolean): void {
  void runHaptic(
    enabled,
    () => Haptics.impact({ style: ImpactStyle.Light }),
    10,
  );
}

/** Selection tick for navigation and picker changes. */
export function triggerHapticSelection(enabled: boolean): void {
  void runHaptic(
    enabled,
    () => Haptics.selectionChanged(),
    7,
  );
}

/** Short confirmation for a successfully saved item. */
export function triggerHapticSuccess(enabled: boolean): void {
  void runHaptic(
    enabled,
    () => Haptics.notification({ type: NotificationType.Success }),
    [10, 35, 10],
  );
}

/** Explicit test action exposed in Settings. */
export function triggerHapticTest(enabled: boolean): void {
  triggerHapticLight(enabled);
}
