export const ALERTS_SEEN_STORAGE_KEY = 'np_patro_alerts_seen_v1';

/**
 * Builds a deterministic snapshot key representing the currently due alerts
 * for a given Kathmandu BS date. Adding a new due item changes the key so
 * the badge lights back up automatically.
 */
export function buildAlertsSnapshotKey(
  bsIso: string,
  dueBirthdayIds: string[],
  dueReminderIds: string[],
): string {
  const bIds = [...dueBirthdayIds].sort().join(',');
  const rIds = [...dueReminderIds].sort().join(',');
  return `${bsIso}|b:${bIds}|r:${rIds}`;
}

/**
 * Badge is visible only when there are due alerts AND the exact current
 * snapshot has not already been seen by opening the Alerts tab.
 */
export function isAlertsBadgeVisible(
  dueCount: number,
  snapshotKey: string,
  lastSeenKey: string | null,
): boolean {
  if (dueCount <= 0) return false;
  if (!snapshotKey) return true;
  return snapshotKey !== lastSeenKey;
}

export function loadLastSeenAlertsKey(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ALERTS_SEEN_STORAGE_KEY);
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function saveLastSeenAlertsKey(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ALERTS_SEEN_STORAGE_KEY, key);
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}
