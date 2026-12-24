import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

function isNativeHapticsAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics');
  } catch {
    return false;
  }
}

/**
 * Light tactile tick for calendar date selection and opening/dismissing sheets.
 * On Android, Capacitor's Haptics plugin respects the device's touch-feedback settings.
 * Silently no-ops in unsupported desktop browsers.
 */
export function triggerHapticLight(enabled: boolean): void {
  if (!enabled) return;
  if (!isNativeHapticsAvailable()) return;
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {
    // Ignore on devices without vibrator motor or when disabled by OS
  });
}

/**
 * Gentle selection click for navigation tab switches.
 * Uses selectionStart/selectionChanged semantics rather than buzzing continuously.
 */
export function triggerHapticSelection(enabled: boolean): void {
  if (!enabled) return;
  if (!isNativeHapticsAvailable()) return;
  void Haptics.selectionChanged().catch(() => {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {
      // No-op
    });
  });
}

/**
 * Subtle success confirmation when saving a birthday or custom holiday.
 */
export function triggerHapticSuccess(enabled: boolean): void {
  if (!enabled) return;
  if (!isNativeHapticsAvailable()) return;
  void Haptics.notification({ type: NotificationType.Success }).catch(() => {
    // No-op
  });
}
