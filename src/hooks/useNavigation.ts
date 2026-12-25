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

export interface UseNavigationParams {
  preferencesRef: MutableRefObject<AppPreferences>;
  overlaysRef: MutableRefObject<OverlayState>;
  onDismissOverlay: (overlay: OverlayKey) => void;
  onCloseSearch: () => void;
  showToast: (text: string, tone?: 'success' | 'info') => void;
  interactive?: boolean;
}

export interface NavigationController {
  activeTab: TabId;
  activeTabRef: MutableRefObject<TabId>;
  navigateToTab: (nextTab: TabId) => void;
  handleSystemBack: () => void;
}

const VALID_TABS: TabId[] = ['calendar', 'yearly', 'birthdays', 'holidays', 'alerts', 'settings'];

export function useNavigation({
  preferencesRef,
  overlaysRef,
  onDismissOverlay,
  onCloseSearch,
  showToast,
  interactive = true,
}: UseNavigationParams): NavigationController {
  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [navStack, setNavStack] = useState<TabId[]>([]);
  const scrollPositionsRef = useRef<Partial<Record<TabId, number>>>({});
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const lastExitAttemptRef = useRef<number | null>(null);

  const activeTabRef = useRef(activeTab);
  const navStackRef = useRef(navStack);
  const interactiveRef = useRef(interactive);
  activeTabRef.current = activeTab;
  navStackRef.current = navStack;
  interactiveRef.current = interactive;

  // Navigate forward while recording originating tab & scroll offset
  const navigateToTab = useCallback(
    (nextTab: TabId) => {
      const current = activeTabRef.current;
      if (current === nextTab) return;
      scrollPositionsRef.current[current] = window.scrollY;
      setNavStack((prev) => pushTabHistory(prev, current, nextTab));
      pendingScrollRestoreRef.current = 0;
      lastExitAttemptRef.current = null;
      setActiveTab(nextTab);
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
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
      pendingScrollRestoreRef.current = resolution.scrollY;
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
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(raf);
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

  return {
    activeTab,
    activeTabRef,
    navigateToTab,
    handleSystemBack,
  };
}
