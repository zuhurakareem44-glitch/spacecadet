/**
 * First-launch preferences (onboarding completion + notification consent).
 *
 * The APK previously had no first-run flow at all: no onboarding, no
 * notification permission prompt, and `android.permissions` listed only
 * INTERNET/ACCESS_NETWORK_STATE — so on Android 13+ the app could never
 * legally ask for notifications. These flags live in SecureStore (same
 * store as the session) and drive:
 *  - `onboarding.tsx` shown once, then skipped forever,
 *  - the notification permission request on the onboarding last page
 *    (asked in context, with a plain-English explanation — never silently).
 */
import * as SecureStore from 'expo-secure-store';

const ONBOARDED_KEY = 'spacecadet_onboarded_v1';
const NOTIFICATIONS_KEY = 'spacecadet_notifications_consent_v1';

export type NotificationConsent = 'granted' | 'denied' | 'not_asked';

export async function hasOnboarded(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ONBOARDED_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markOnboarded(): Promise<void> {
  // No swallowed failures: onboarding's finish() awaits this before
  // navigating, so a failed write must surface (and be retried) instead
  // of silently re-showing onboarding on the next launch.
  await SecureStore.setItemAsync(ONBOARDED_KEY, '1');
}

export async function getNotificationConsent(): Promise<NotificationConsent> {
  try {
    const v = await SecureStore.getItemAsync(NOTIFICATIONS_KEY);
    if (v === 'granted' || v === 'denied') return v;
    return 'not_asked';
  } catch {
    return 'not_asked';
  }
}

export async function setNotificationConsent(consent: Exclude<NotificationConsent, 'not_asked'>): Promise<void> {
  await SecureStore.setItemAsync(NOTIFICATIONS_KEY, consent).catch(() => undefined);
}
