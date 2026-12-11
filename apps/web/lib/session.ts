/**
 * Browser session helpers. The dev adapter token is kept in sessionStorage so
 * Preview/E2E flows work without cookies plumbing; production switches to
 * HTTP-only cookies via the BFF when ADR-002 lands (§8.4). Never store
 * long-lived tokens in localStorage (§12.1).
 *
 * Session changes are broadcast to subscribers (in-module listeners plus a
 * DOM CustomEvent) so header/bottom-nav chrome updates IMMEDIATELY on
 * sign-in/sign-out/delete-account instead of only after the next navigation
 * or a manual refresh — the stale-bottom-nav bug.
 */
'use client';

const TOKEN_KEY = 'spacecadet_token';
const USER_KEY = 'spacecadet_user';

export const SESSION_CHANGED_EVENT = 'spacecadet:session-changed';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  staffRoles?: string[];
}

type SessionListener = () => void;
const listeners = new Set<SessionListener>();

/** Subscribe to session changes (sign-in, sign-out, profile edits). */
export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitSessionChange(): void {
  for (const fn of listeners) fn();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(TOKEN_KEY);
}

// Cache the parsed user keyed by the raw stored string so
// useSyncExternalStore snapshots stay referentially stable between renders
// (a fresh JSON.parse every call would loop React's external-store check).
let cachedRaw: string | null | undefined;
let cachedUser: SessionUser | null = null;

export function getSessionUser(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(USER_KEY);
  if (raw === cachedRaw) return cachedUser;
  cachedRaw = raw;
  cachedUser = null;
  if (!raw) return null;
  try {
    cachedUser = JSON.parse(raw) as SessionUser;
  } catch {
    cachedUser = null;
  }
  return cachedUser;
}

export function saveSession(token: string, user: SessionUser): void {
  window.sessionStorage.setItem(TOKEN_KEY, token);
  window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  cachedRaw = undefined; // force re-parse on next read
  emitSessionChange();
}

export function clearSession(): void {
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(USER_KEY);
  cachedRaw = undefined;
  emitSessionChange();
}

export function isOpsUser(user: SessionUser | null): boolean {
  return Boolean(user?.staffRoles && user.staffRoles.length > 0);
}
