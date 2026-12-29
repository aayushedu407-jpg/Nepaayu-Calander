import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { AppPreferences, TabId } from '../types/calendar';
import { triggerHapticLight, triggerHapticSelection } from '../utils/haptics';
import {
  pushTabHistory,
  resolveBackAction,
  type OverlayKey,
  type OverlayState,
} from '../utils/navigationStack';

import { prefersReducedMotion } from '../utils/motion';

export interface UseNavigationParams {
  preferencesRef: MutableRefObject<AppPreferences>;
  overlaysRef: MutableRefObject<OverlayState>;
  onDismissOverlay: (overlay: OverlayKey) => void;
  onCloseSearch: () => void;
  showToast: (text: string, tone?: 'success' | 'info') => void;
  onRetapAtTop?: (tab: TabId) => void;
  interactive?: boolean;
}

export interface NavigationController {
  activeTab: TabId;
  activeTabRef: MutableRefObject<TabId>;
  navigateToTab: (nextTab: TabId) => void;
  handleSystemBack: () => void;
  retapActiveTab: () => void;
}

const VALID_TABS: TabId[] = ['calendar', 'yearly', 'birthdays', 'holidays', 'alerts', 'settings'];

export function useNavigation({
  preferencesRef,
  overlaysRef,
  onDismissOverlay,
  onCloseSearch,
  showToast,
  onRetapAtTop,
  interactive = true,
}: UseNavigationParams): NavigationController {
  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [navStack, setNavStack] = useState<TabId[]>([]);
  const scrollPositionsRef = useRef<Partial<Record<TabId, number>>>({});
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const lastExitAttemptRef = useRef<number | null>(null);
  const isPopStateRef = useRef(false);

  const activeTabRef = useRef(activeTab);
  const navStackRef = useRef(navStack);
  const interactiveRef = useRef(interactive);
  const onRetapAtTopRef = useRef(onRetapAtTop);
  activeTabRef.current = activeTab;
  navStackRef.current = navStack;
  interactiveRef.current = interactive;
  onRetapAtTopRef.current = onRetapAtTop;

  // Tap-to-top on active tab; if already near top, invoke optional contextual reset (e.g., Calendar -> Today).
  const retapActiveTab = useCallback(() => {
    const current = activeTabRef.current;
    if (typeof window !== 'undefined' && window.scrollY > 12) {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      scrollPositionsRef.current[current] = 0;
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      return;
    }
    onRetapAtTopRef.current?.(current);
  }, [preferencesRef]);

  // Navigate while remembering EVERY tab's scroll position (forward AND back).
  const navigateToTab = useCallback(
    (nextTab: TabId) => {
      const current = activeTabRef.current;
      if (current === nextTab) {
        retapActiveTab();
        return;
      }
      scrollPositionsRef.current[current] = window.scrollY;
      setNavStack((prev) => pushTabHistory(prev, current, nextTab));
      // HolidaysView always focuses directly on today's or the next upcoming holiday on entry.
      pendingScrollRestoreRef.current =
        nextTab === 'holidays' ? null : Math.max(0, scrollPositionsRef.current[nextTab] ?? 0);
      lastExitAttemptRef.current = null;
      setActiveTab(nextTab);
      if (typeof window !== 'undefined' && !isPopStateRef.current) {
        try {
          window.history.pushState({ nepaayuTab: nextTab }, '');
        } catch {
          // Ignore sandboxed iframe history errors.
        }
      }
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef, retapActiveTab],
  );

  // Unified Back action handler for Android system Back button
  const handleSystemBack = useCallback(() => {
    if (!interactiveRef.current) return;
    const resolution = resolveBackAction({
      overlays: overlaysRef.current,
      activeTab: activeTabRef.current,
      navStack: navStackRef.current,
      scrollPositions: scrollPositionsRef.current,
      lastExitAttemptAt: lastExitAttemptRef.current,
      nowMs: Date.now(),
    });

    if (resolution.type === 'dismiss-overlay') {
      onDismissOverlay(resolution.overlay);
      return;
    }

    if (resolution.type === 'pop-tab') {
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      scrollPositionsRef.current[activeTabRef.current] = window.scrollY;
      pendingScrollRestoreRef.current =
        resolution.nextTab === 'holidays' ? null : resolution.scrollY;
      lastExitAttemptRef.current = null;
      setNavStack(resolution.nextStack);
      setActiveTab(resolution.nextTab);
      return;
    }

    if (resolution.type === 'confirm-exit') {
      lastExitAttemptRef.current = resolution.timestamp;
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast('Press Back again to exit', 'info');
      return;
    }

    if (resolution.type === 'exit') {
      try {
        void CapacitorApp.exitApp();
      } catch {
        // Not available on web
      }
    }
  }, [onDismissOverlay, overlaysRef, preferencesRef, showToast]);

  // Register Capacitor Android hardware/gesture Back button listener
  useEffect(() => {
    let isNative = false;
    try {
      isNative = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App');
    } catch {
      isNative = false;
    }
    if (!isNative) return;

    let handle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;
    void CapacitorApp.addListener('backButton', () => {
      handleSystemBack();
    })
      .then((listener) => {
        if (cancelled) {
          void listener.remove();
        } else {
          handle = listener;
        }
      })
      .catch(() => {
        // Ignore if native listener registration is unavailable.
      });

    return () => {
      cancelled = true;
      if (handle) void handle.remove();
    };
  }, [handleSystemBack]);

  // Restore saved scroll position (on Back) or scroll to top (on forward tab switch)
  useEffect(() => {
    const targetY = pendingScrollRestoreRef.current;
    if (targetY === null) return;
    pendingScrollRestoreRef.current = null;
    window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
  }, [activeTab]);

  // Handle widget / notification deep links (nepaayu://open?tab=... or ?tab=...)
  useEffect(() => {
    const handleDeepUrl = (rawUrl?: string | null) => {
      if (!rawUrl) return;
      try {
        const parsed = new URL(rawUrl, 'https://nepaayu.local');
        const tabParam = parsed.searchParams.get('tab') as TabId | null;
        if (tabParam && VALID_TABS.includes(tabParam)) {
          onCloseSearch();
          navigateToTab(tabParam);
        }
      } catch {
        // Ignore invalid URL payloads
      }
    };

    handleDeepUrl(window.location.search);

    let isNative = false;
    try {
      isNative = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App');
    } catch {
      isNative = false;
    }
    if (!isNative) return;

    let urlHandle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;

    void CapacitorApp.getLaunchUrl()
      .then((res) => {
        if (!cancelled && res?.url) handleDeepUrl(res.url);
      })
      .catch(() => {
        // Ignore launch URL lookup errors.
      });

    void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      handleDeepUrl(url);
    })
      .then((listener) => {
        if (cancelled) {
          void listener.remove();
        } else {
          urlHandle = listener;
        }
      })
      .catch(() => {
        // Ignore if appUrlOpen listener cannot attach.
      });

    return () => {
      cancelled = true;
      if (urlHandle) void urlHandle.remove();
    };
  }, [navigateToTab, onCloseSearch]);

  // Mirror browser Back button with our unified Android Back resolver (safe inside iframes).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (!interactiveRef.current) return;
      isPopStateRef.current = true;
      handleSystemBack();
      window.setTimeout(() => {
        isPopStateRef.current = false;
      }, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleSystemBack]);

  return {
    activeTab,
    activeTabRef,
    navigateToTab,
    handleSystemBack,
    retapActiveTab,
  };
}
