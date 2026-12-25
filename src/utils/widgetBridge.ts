import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  AppPreferences,
  KathmanduDateTime,
  UpcomingBirthday,
} from '../types/calendar';
import { formatCountdownLabel } from './birthdays';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatAdIso,
  formatBsDateFull,
} from './bsCalendar';
import type { UpcomingDashboardData } from './upcomingDashboard';

export interface WidgetSnapshot {
  todayBsText: string;
  todayAdText: string;
  weekdayText: string;
  nextBirthdayTitle: string;
  nextBirthdaySub: string;
  nextBirthdayAdIso?: string;
  nextBirthdayTurningAge?: number | null;
  nextEventTitle: string;
  nextEventSub: string;
  nextEventAdIso?: string;
  nextEventSubtitle?: string;
  upcomingLines: string[];
  themeMode: 'light' | 'dark' | 'pitch-black';
  digitScript: 'ne' | 'en';
  updatedAtIso: string;
}

interface WidgetBridgePluginInterface {
  updateWidgetData(options: WidgetSnapshot): Promise<{ updated: boolean }>;
  refreshWidgets(): Promise<{ refreshed: boolean }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePluginInterface>('WidgetBridge');

export function buildWidgetSnapshot(params: {
  nowKtm: KathmanduDateTime;
  upcomingBirthdays: UpcomingBirthday[];
  upcomingDashboard: UpcomingDashboardData;
  preferences: AppPreferences;
  resolvedMode: 'light' | 'dark';
}): WidgetSnapshot {
  const { nowKtm, upcomingBirthdays, upcomingDashboard, preferences, resolvedMode } = params;
  const script = preferences.digitScript;
  const weekday = WEEKDAYS[nowKtm.weekdayIndex];

  const nextBday = upcomingBirthdays[0] ?? null;
  const nextBirthdayTitle = nextBday ? nextBday.name : 'No birthdays saved';
  const nextBirthdayAdIso = nextBday ? formatAdIso(nextBday.nextAd) : '';
  const nextBirthdayTurningAge =
    nextBday && nextBday.turningAge !== null && nextBday.turningAge > 0
      ? nextBday.turningAge
      : null;
  const nextBirthdaySub = nextBday
    ? `${formatCountdownLabel(nextBday.daysUntil)}${
        nextBirthdayTurningAge !== null ? ` · Turns ${nextBirthdayTurningAge}` : ''
      }`
    : 'Tap to add BS birthdays';

  const nextNonBirthdayEvent =
    upcomingDashboard.allUpcoming.find((item) => item.kind !== 'birthday') ??
    upcomingDashboard.allUpcoming[0] ??
    null;

  const nextEventTitle = nextNonBirthdayEvent
    ? nextNonBirthdayEvent.title
    : 'No upcoming events';
  const nextEventAdIso = nextNonBirthdayEvent ? formatAdIso(nextNonBirthdayEvent.ad) : '';
  const nextEventSubtitle = nextNonBirthdayEvent ? nextNonBirthdayEvent.subtitle : '';
  const nextEventSub = nextNonBirthdayEvent
    ? `${nextNonBirthdayEvent.countdownLabel} · ${nextNonBirthdayEvent.subtitle}`
    : 'Tap to view BS calendar';

  const upcomingLines = upcomingDashboard.allUpcoming
    .slice(0, 3)
    .map((item) => `${item.countdownLabel} · ${item.title}`);

  const themeMode: WidgetSnapshot['themeMode'] =
    resolvedMode === 'dark'
      ? preferences.pitchBlack
        ? 'pitch-black'
        : 'dark'
      : 'light';

  return {
    todayBsText: `${formatBsDateFull(nowKtm.bs, script)} ${script === 'ne' ? 'बि.सं.' : 'BS'}`,
    todayAdText: formatAdDateFull(nowKtm.ad),
    weekdayText: weekday ? (script === 'ne' ? weekday.ne : weekday.en) : '',
    nextBirthdayTitle,
    nextBirthdaySub,
    nextBirthdayAdIso,
    nextBirthdayTurningAge,
    nextEventTitle,
    nextEventSub,
    nextEventAdIso,
    nextEventSubtitle,
    upcomingLines,
    themeMode,
    digitScript: script,
    updatedAtIso: new Date().toISOString(),
  };
}

let lastWidgetSignature = '';

export function buildWidgetSnapshotSignature(snapshot: WidgetSnapshot): string {
  return JSON.stringify([
    snapshot.todayBsText,
    snapshot.todayAdText,
    snapshot.weekdayText,
    snapshot.nextBirthdayTitle,
    snapshot.nextBirthdaySub,
    snapshot.nextBirthdayAdIso ?? '',
    snapshot.nextBirthdayTurningAge ?? null,
    snapshot.nextEventTitle,
    snapshot.nextEventSub,
    snapshot.nextEventAdIso ?? '',
    snapshot.nextEventSubtitle ?? '',
    snapshot.upcomingLines,
    snapshot.themeMode,
    snapshot.digitScript,
  ]);
}

export async function syncAndroidWidgets(params: {
  nowKtm: KathmanduDateTime;
  upcomingBirthdays: UpcomingBirthday[];
  upcomingDashboard: UpcomingDashboardData;
  preferences: AppPreferences;
  resolvedMode: 'light' | 'dark';
}): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('WidgetBridge')) {
      return false;
    }
    const snapshot = buildWidgetSnapshot(params);
    const signature = buildWidgetSnapshotSignature(snapshot);
    if (signature === lastWidgetSignature) {
      return false;
    }
    await WidgetBridge.updateWidgetData(snapshot);
    lastWidgetSignature = signature;
    return true;
  } catch {
    return false;
  }
}
