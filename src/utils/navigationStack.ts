import type { KathmanduDateTime, TabId } from '../types/calendar';

export interface OverlayState {
  actionMenuOpen?: boolean;
  tabShortcutMenuOpen?: boolean;
  creationSheetOpen?: boolean;
  searchOpen?: boolean;
  dateConverterOpen?: boolean;
  backupOpen: boolean;
  holidayModalOpen: boolean;
  birthdayModalOpen: boolean;
  reminderModalOpen: boolean;
  contactProfileOpen?: boolean;
  importContactsOpen?: boolean;
  conflictsModalOpen?: boolean;
  linkContactOpen?: boolean;
  pickerSheetOpen: boolean;
  reminderDetailOpen: boolean;
  mobileSheetOpen: boolean;
}

export type OverlayKey =
  | 'actionMenu'
  | 'tabShortcutMenu'
  | 'creationSheet'
  | 'search'
  | 'dateConverter'
  | 'backup'
  | 'holidayModal'
  | 'birthdayModal'
  | 'reminderModal'
  | 'contactProfile'
  | 'importContacts'
  | 'conflictsModal'
  | 'linkContact'
  | 'pickerSheet'
  | 'reminderDetail'
  | 'mobileSheet';

export type BackResolution =
  | { type: 'dismiss-overlay'; overlay: OverlayKey }
  | { type: 'pop-tab'; nextTab: TabId; nextStack: TabId[]; scrollY: number }
  | { type: 'confirm-exit'; timestamp: number }
  | { type: 'exit' };

export const EXIT_CONFIRM_WINDOW_MS = 2000;
export const MAX_NAV_STACK_LENGTH = 16;

/**
 * Returns the topmost open dialog/sheet so Android Back
 * dismisses transient UI before navigating away from the screen.
 */
export function getTopOpenOverlay(overlays: OverlayState): OverlayKey | null {
  if (overlays.tabShortcutMenuOpen) return 'tabShortcutMenu';
  if (overlays.actionMenuOpen) return 'actionMenu';
  if (overlays.pickerSheetOpen) return 'pickerSheet';
  if (overlays.linkContactOpen) return 'linkContact';
  if (overlays.conflictsModalOpen) return 'conflictsModal';
  if (overlays.importContactsOpen) return 'importContacts';
  if (overlays.contactProfileOpen) return 'contactProfile';
  if (overlays.backupOpen) return 'backup';
  if (overlays.holidayModalOpen) return 'holidayModal';
  if (overlays.birthdayModalOpen) return 'birthdayModal';
  if (overlays.reminderModalOpen) return 'reminderModal';
  if (overlays.creationSheetOpen) return 'creationSheet';
  if (overlays.reminderDetailOpen) return 'reminderDetail';
  if (overlays.searchOpen) return 'search';
  if (overlays.dateConverterOpen) return 'dateConverter';
  if (overlays.mobileSheetOpen) return 'mobileSheet';
  return null;
}

/**
 * Pushes the originating tab onto the history stack before switching.
 * Avoids consecutive duplicate entries and bounds stack growth.
 */
export function pushTabHistory(
  stack: TabId[],
  currentTab: TabId,
  nextTab: TabId,
): TabId[] {
  if (currentTab === nextTab) return stack;
  const trimmed =
    stack.length > 0 && stack[stack.length - 1] === currentTab
      ? stack
      : [...stack, currentTab];
  return trimmed.length > MAX_NAV_STACK_LENGTH
    ? trimmed.slice(trimmed.length - MAX_NAV_STACK_LENGTH)
    : trimmed;
}

/**
 * Pure resolver for Android system Back / Escape key presses.
 * Priority:
 *   1. Dismiss topmost open dialog/sheet/drawer
 *   2. Pop previous screen from navigation stack (restoring saved scrollY)
 *   3. Return to home ('calendar') if somehow off-home with an empty stack
 *   4. Double-back-to-exit confirmation when already on home ('calendar')
 */
export function resolveBackAction(params: {
  overlays: OverlayState;
  activeTab: TabId;
  navStack: TabId[];
  scrollPositions: Partial<Record<TabId, number>>;
  lastExitAttemptAt: number | null;
  nowMs: number;
  exitWindowMs?: number;
}): BackResolution {
  const {
    overlays,
    activeTab,
    navStack,
    scrollPositions,
    lastExitAttemptAt,
    nowMs,
    exitWindowMs = EXIT_CONFIRM_WINDOW_MS,
  } = params;

  const topOverlay = getTopOpenOverlay(overlays);
  if (topOverlay) {
    return { type: 'dismiss-overlay', overlay: topOverlay };
  }

  if (navStack.length > 0) {
    const nextStack = navStack.slice(0, -1);
    const nextTab = navStack[navStack.length - 1];
    return {
      type: 'pop-tab',
      nextTab,
      nextStack,
      scrollY: Math.max(0, scrollPositions[nextTab] ?? 0),
    };
  }

  if (activeTab !== 'calendar') {
    return {
      type: 'pop-tab',
      nextTab: 'calendar',
      nextStack: [],
      scrollY: Math.max(0, scrollPositions.calendar ?? 0),
    };
  }

  if (lastExitAttemptAt !== null && nowMs - lastExitAttemptAt <= exitWindowMs) {
    return { type: 'exit' };
  }

  return { type: 'confirm-exit', timestamp: nowMs };
}

/**
 * Prevents periodic 30s clock ticks from triggering full App re-renders
 * when the displayed Kathmandu date, hour, and minute are unchanged.
 */
export function hasKathmanduMinuteChanged(
  prev: KathmanduDateTime,
  next: KathmanduDateTime,
): boolean {
  return (
    prev.adIso !== next.adIso ||
    prev.bsIso !== next.bsIso ||
    prev.hours !== next.hours ||
    prev.minutes !== next.minutes
  );
}
