'use client';

/** Header auth state: sign-in link, or account links when signed in. */
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clearSession, getSessionUser, isOpsUser, type SessionUser } from '../lib/session';

export function NavAuth() {
  const router = useRouter();
  // Client component under "use client": sessionStorage is available here.
  const [user, setUser] = useState<SessionUser | null>(() => getSessionUser());

  if (!user) {
    return (
      <>
        <Link href="/login" className="rounded-md bg-[#0e7c7b] px-3 py-1.5 font-semibold hover:bg-[#0a5e5d]">
          Sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/space" className="hover:text-[#e8a33d]">My SpaceCadet</Link>
      {isOpsUser(user) ? (
        <Link href="/ops" className="hover:text-[#e8a33d]">Operations</Link>
      ) : null}
      <button
        type="button"
        className="hover:text-[#e8a33d]"
        onClick={() => {
          clearSession();
          setUser(null);
          router.push('/');
          router.refresh();
        }}
      >
        Sign out ({user.displayName.split(' ')[0]})
      </button>
    </>
  );
}
