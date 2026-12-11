'use client';

/** Header auth state: sign-in action, or account links when signed in.
 *  The Header owns the primary instance; this component remains for any
 *  surface that needs a compact auth cluster. */
import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clearSession, getSessionUser, isOpsUser, subscribeSession } from '../lib/session';

export function NavAuth() {
  const router = useRouter();
  // Reactive session read — updates the instant the session changes.
  const user = useSyncExternalStore(subscribeSession, getSessionUser, () => null);

  const linkCls =
    'px-3 py-2 text-sm font-medium text-sc-neutral-700 transition-colors hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald';

  if (!user) {
    return (
      <Link href="/login" className="sc-btn-primary !min-h-11 !px-5 text-sm">
        Sign in
      </Link>
    );
  }

  return (
    <>
      <Link href="/space" className={linkCls}>My SpaceCadet</Link>
      {isOpsUser(user) ? (
        <Link href="/ops" className={linkCls}>Operations</Link>
      ) : null}
      <button
        type="button"
        className="px-3 py-2 text-sm font-medium text-sc-neutral-700 transition-colors hover:text-sc-danger focus-visible:outline-2 focus-visible:outline-sc-danger"
        onClick={() => {
          clearSession(); // broadcasts — every consumer updates at once
          router.push('/');
          router.refresh();
        }}
      >
        Sign out ({user.displayName.split(' ')[0]})
      </button>
    </>
  );
}
