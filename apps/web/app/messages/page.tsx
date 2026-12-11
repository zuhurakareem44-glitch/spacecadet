'use client';

/**
 * /messages — signed-in inbox. Mirrors the /space session pattern: read the
 * token synchronously, bounce to /login when signed out, otherwise render
 * the messaging inbox client. Normal AppShell chrome (not a focused route).
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessagingInbox } from '../../components/MessagingInbox';
import { getLocaleClient } from '../../lib/i18n';
import { getToken } from '../../lib/session';

export default function MessagesPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const locale = getLocaleClient();
  const sw = locale === 'sw';

  useEffect(() => {
    const tok = getToken();
    if (!tok) {
      router.replace('/login');
      return;
    }
    setToken(tok);
    setReady(true);
  }, [router]);

  if (!ready || !token) {
    return (
      <div className="mx-auto max-w-3xl py-10" aria-busy="true">
        <div className="sc-skeleton h-9 w-48" />
        <div className="mt-6 space-y-3">
          <div className="sc-skeleton h-20 w-full" />
          <div className="sc-skeleton h-20 w-full" />
        </div>
        <p className="sr-only" role="status">{sw ? 'Inapakia mazungumzo…' : 'Loading conversations…'}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-sc-brand-emerald">
        {sw ? 'Mazungumzo yako' : 'Your conversations'}
      </p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-sc-neutral-900">
        {sw ? 'Ujumbe' : 'Messages'}
      </h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-sc-neutral-600">
        {sw
          ? 'Majadiliano yote kuhusu maswali, maoni na maagizo ya kutazama — yaliyorekodiwa kwenye jukwaa.'
          : 'Every enquiry, offer and viewing conversation in one place — recorded on-platform so both sides stay protected.'}
      </p>
      <div className="mt-6">
        <MessagingInbox token={token} locale={locale} />
      </div>
    </div>
  );
}
