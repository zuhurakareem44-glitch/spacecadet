'use client';

/**
 * /messages/[id] — conversation thread. Mirrors /messages page pattern:
 * token from the session store, bounce to /login when signed out. The
 * thread itself (polling, optimistic send, receipts) lives in
 * MessageThread.
 */
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageThread } from '../../../components/MessageThread';
import { getLocaleClient } from '../../../lib/i18n';
import { getToken } from '../../../lib/session';

export default function MessageThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const locale = getLocaleClient();
  const sw = locale === 'sw';

  useEffect(() => {
    const tok = getToken();
    if (!tok) {
      router.replace('/login');
      return;
    }
    setToken(tok);
  }, [router]);

  if (!token) {
    return (
      <div className="mx-auto max-w-3xl py-10" aria-busy="true">
        <div className="sc-skeleton h-9 w-48" />
        <div className="mt-6 space-y-3">
          <div className="sc-skeleton h-16 w-2/3" />
          <div className="ml-auto sc-skeleton h-16 w-1/2" />
        </div>
        <p className="sr-only" role="status">{sw ? 'Inapakia mazungumzo…' : 'Loading conversation…'}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <MessageThread conversationId={id} token={token} locale={locale} />
    </div>
  );
}
