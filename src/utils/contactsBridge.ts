import { Capacitor, registerPlugin } from '@capacitor/core';
import { buildGoogleContactWebUrl, buildSmsHref, buildTelHref } from './contactBirthdays';

interface ContactsBridgePluginInterface {
  dialPhone(options: { phone: string }): Promise<{ opened: boolean }>;
  sendSms(options: { phone: string; body?: string }): Promise<{ opened: boolean }>;
  openGoogleContact(options: { url: string }): Promise<{ opened: boolean }>;
  schedulePeriodicSync(options: {
    enabled: boolean;
    intervalHours?: number;
  }): Promise<{ scheduled: boolean }>;
  consumePendingBackgroundSync(): Promise<{ due: boolean }>;
}

const ContactsBridge = registerPlugin<ContactsBridgePluginInterface>('ContactsBridge');

export function isNativeContactsBridgeAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('ContactsBridge');
}

function triggerWebAnchor(href: string, externalTab = false): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = href;
  if (externalTab) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export async function openDialerForContact(phone: string | undefined): Promise<boolean> {
  const href = buildTelHref(phone);
  if (!href) return false;
  if (isNativeContactsBridgeAvailable()) {
    try {
      const res = await ContactsBridge.dialPhone({ phone: href.replace(/^tel:/, '') });
      return res.opened;
    } catch {
      // Fall through to link navigation
    }
  }
  triggerWebAnchor(href, false);
  return true;
}

export async function openSmsComposerForContact(
  phone: string | undefined,
  body?: string,
): Promise<boolean> {
  const href = buildSmsHref(phone);
  if (!href) return false;
  if (isNativeContactsBridgeAvailable()) {
    try {
      const res = await ContactsBridge.sendSms({
        phone: href.replace(/^sms:/, ''),
        ...(body ? { body } : {}),
      });
      return res.opened;
    } catch {
      // Fall through to link navigation
    }
  }
  const webHref = body ? `${href}?body=${encodeURIComponent(body)}` : href;
  triggerWebAnchor(webHref, false);
  return true;
}

export async function openInGoogleContacts(resourceName: string | undefined): Promise<boolean> {
  const url = buildGoogleContactWebUrl(resourceName);
  if (!url) return false;
  if (isNativeContactsBridgeAvailable()) {
    try {
      const res = await ContactsBridge.openGoogleContact({ url });
      return res.opened;
    } catch {
      // Fall through
    }
  }
  triggerWebAnchor(url, true);
  return true;
}

export async function configureNativeContactsPeriodicSync(
  enabled: boolean,
  intervalHours = 12,
): Promise<boolean> {
  if (!isNativeContactsBridgeAvailable()) return false;
  try {
    const res = await ContactsBridge.schedulePeriodicSync({ enabled, intervalHours });
    return res.scheduled;
  } catch {
    return false;
  }
}

export async function consumePendingNativeContactsSync(): Promise<boolean> {
  if (!isNativeContactsBridgeAvailable()) return false;
  try {
    const res = await ContactsBridge.consumePendingBackgroundSync();
    return Boolean(res.due);
  } catch {
    return false;
  }
}
