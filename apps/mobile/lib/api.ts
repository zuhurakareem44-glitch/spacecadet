/**
 * Mobile API client — same /api/v1 contract as web (SPEC §8.6, §14.7).
 * The token lives in SecureStore (never plain AsyncStorage for credentials).
 * Offline booking/payment NEVER pretends success (§18.6): mutations require a
 * reachable API and surface pending states honestly.
 */
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const TOKEN_KEY = 'spacecadet_access_token';
const USER_KEY = 'spacecadet_user';

/**
 * Resolve the API base URL defensively: EAS/CI env values sometimes carry
 * trailing whitespace (a single stray space in the Render/Vercel dashboard
 * took the live web marketplace down — see commit 3205685), and a trailing
 * slash would double every path segment. Trim both. The image origin is
 * derived from the same value so cover/object keys (which the API returns
 * as web-relative paths like `/catalogue/.../01-cover.jpg`) resolve against
 * the deployed web app — the API itself 404s those paths.
 */
function resolveBaseUrl(): string {
  const raw =
    (Constants.expoConfig?.extra?.['apiBaseUrl'] as string | undefined) ??
    (process.env['EXPO_PUBLIC_API_BASE_URL'] as string | undefined) ??
    'http://10.0.2.2:4000/api/v1'; // Android emulator → host localhost
  return (raw ?? '').trim().replace(/\/+$/, '');
}

const BASE_URL: string = resolveBaseUrl();

/**
 * Origin that serves static/media objects. Web-relative cover paths are
 * served by the web deployment (apps/web/public), not the API, so prepend
 * the web origin. Configurable via EXPO_PUBLIC_WEB_BASE_URL / extra.webBaseUrl;
 * defaults match the current Vercel production alias.
 */
function resolveWebOrigin(): string {
  const raw =
    (Constants.expoConfig?.extra?.['webBaseUrl'] as string | undefined) ??
    (process.env['EXPO_PUBLIC_WEB_BASE_URL'] as string | undefined) ??
    'https://spacecadet-reg-a939.vercel.app';
  return (raw ?? '').trim().replace(/\/+$/, '');
}

const WEB_ORIGIN: string = resolveWebOrigin();

/** Turn an API-returned object/cover key into a loadable absolute URI. */
export function mediaUri(objectKey: string | null | undefined): string | null {
  if (!objectKey) return null;
  const key = objectKey.trim();
  if (!key) return null;
  if (/^https?:\/\//i.test(key)) return key;
  return `${WEB_ORIGIN}${key.startsWith('/') ? '' : '/'}${key}`;
}

export interface MobileOffer {
  id: string;
  transactionMode: string;
  amountMinor: string;
  currency: string;
  priceUnit: string;
  negotiationEnabled: boolean;
}

export interface MobileListing {
  id: string;
  slug: string | null;
  title: string;
  description: string;
  categorySlug: string;
  status: string;
  offers: MobileOffer[];
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
}

export interface MobileParty {
  id: string;
  kind: 'individual' | 'organization';
  displayName: string;
  role: string;
}

export async function saveSession(token: string, user: SessionUser): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export class MobileApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken().catch(() => null);
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    // Offline (§18.6): never fake success for bookings/payments.
    throw new MobileApiError(0, 'OFFLINE', 'No connection. SpaceCadet won’t pretend a booking succeeded offline — please reconnect.');
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (body['error'] ?? {}) as { code?: string; message?: string };
    throw new MobileApiError(res.status, err.code ?? 'HTTP_ERROR', err.message ?? res.statusText);
  }
  return body as T;
}

export const mobileApi = {
  baseUrl: BASE_URL,
  webOrigin: WEB_ORIGIN,
  mediaUri,
  search(params: { q?: string; category?: string; sort?: string; limit?: number }) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v));
    return request<{ items: MobileListing[]; meta: { total: number } }>(`/listings?${qs.toString()}`);
  },
  getListing(idOrSlug: string) {
    return request<MobileListing & { media: unknown[] }>(`/listings/${encodeURIComponent(idOrSlug)}`);
  },
  login(email: string, password: string) {
    return request<{ accessToken: string; user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
  },
  /**
   * Create an account in-app (POST /auth/register). The installed APK must
   * be able to onboard a first-time user without the website — login alone
   * dead-ends anyone who has never registered on web. Mirrors the web
   * register contract (accountKind customer/seller).
   */
  register(input: { email: string; password: string; displayName: string; phone?: string; accountKind?: 'customer' | 'seller' }) {
    return request<{ accessToken: string; user: SessionUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email.trim(),
        password: input.password,
        displayName: input.displayName.trim(),
        ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
        ...(input.accountKind ? { accountKind: input.accountKind } : {}),
      }),
    });
  },
  placeHold(offerId: string, body: { startsAt: string; endsAt: string }) {
    return request<{ id: string; status: string; totalMinor: string; currency: string }>(`/offers/${offerId}/booking-holds`, {
      method: 'POST',
      headers: { 'Idempotency-Key': `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
      body: JSON.stringify(body),
    });
  },
  createEnquiry(offerId: string, message?: string) {
    return request<{ id: string; status: string }>(`/offers/${offerId}/enquiries`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  myBookings() {
    return request<Array<{ id: string; status: string; startsAt: string; endsAt: string; totalMinor: string; currency: string }>>('/me/bookings');
  },
  offerAvailability(offerId: string) {
    return request<{ managed: boolean; bookedRanges: Array<{ startsAt: string; endsAt: string; status: string }> }>(`/offers/${offerId}/availability`);
  },
  saveListing(listingId: string) {
    return request(`/listings/${listingId}/save`, { method: 'POST' });
  },
  unsaveListing(listingId: string) {
    return request(`/listings/${listingId}/save`, { method: 'DELETE' });
  },
  mySaved() {
    return request<MobileListing[]>('/listings/mine/saved');
  },
  reportListing(listingId: string, reason: string, details?: string) {
    return request<{ id: string; status: string }>(`/listings/${listingId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason, details }),
    });
  },
  recordView(listingId: string) {
    return request(`/listings/${listingId}/view`, { method: 'POST' });
  },
  myOrganizations() {
    return request<MobileParty[]>('/organizations');
  },
  personalParty() {
    return request<MobileParty | null>('/organizations/me/personal');
  },
  createOrganization(legalName: string, phone?: string) {
    return request<{ id: string; legalName: string; countryCode: string; role: string }>('/organizations', {
      method: 'POST',
      body: JSON.stringify({ legalName, phone }),
    });
  },
};
