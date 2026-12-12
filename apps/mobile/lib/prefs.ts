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

/**
 * One-shot completion event for the root gate. The gate reads the flag
 * once at cold start and holds the result in state; without this signal
 * it would hold `false` for the whole session and bounce the user back
 * to /onboarding after they finish (observed on device, v0.1.8). The
 * listener only ever flips false → true, once — it performs no
 * navigation, so it cannot loop.
 */
type OnboardedListener = () => void;
const onboardedListeners = new Set<OnboardedListener>();
export function subscribeOnboarded(listener: OnboardedListener): () => void {
  onboardedListeners.add(listener);
  return () => {
    onboardedListeners.delete(listener);
  };
}
function emitOnboarded(): void {
  for (const listener of onboardedListeners) listener();
}

export async function hasOnboarded(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ONBOARDED_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markOnboarded(): Promise<void> {
  // Best-effort alone. Onboarding's finish() navigates in a finally
  // block, so a SecureStore hiccup can never strand the user on the
  // onboarding screen or in a retry loop — the user always proceeds.
  // The gate is then told (in-session) so its cold-start state flips to
  // onboarded and <Redirect> never bounces the user back here.
  await SecureStore.setItemAsync(ONBOARDED_KEY, '1').catch(() => undefined);
  emitOnboarded();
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
