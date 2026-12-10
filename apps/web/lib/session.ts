/**
 * Browser session helpers. The dev adapter token is kept in sessionStorage so
 * Preview/E2E flows work without cookies plumbing; production switches to
 * HTTP-only cookies via the BFF when ADR-002 lands (§8.4). Never store
 * long-lived tokens in localStorage (§12.1).
 */
'use client';

const TOKEN_KEY = 'spacecadet_token';
const USER_KEY = 'spacecadet_user';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  staffRoles?: string[];
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function getSessionUser(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: SessionUser): void {
  window.sessionStorage.setItem(TOKEN_KEY, token);
  window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(USER_KEY);
}

export function isOpsUser(user: SessionUser | null): boolean {
  return Boolean(user?.staffRoles && user.staffRoles.length > 0);
}
