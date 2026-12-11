'use client';

/**
 * Email verification landing: reads ?token= from the verification email
 * link, verifies it with the API, and reports the result honestly
 * (expired/invalid links offer a resend).
 */
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '../../lib/api';
import { IconAlert, IconCheck, IconChevronLeft, LogoMark } from '../../components/icons';

function VerifyInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  // No token in the URL means the link is already invalid — derive the
  // initial state instead of setting it in an effect.
  const [state, setState] = useState<'checking' | 'done' | 'failed'>(() => (token ? 'checking' : 'failed'));
  const [email, setEmail] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resent, setResent] = useState(false);
  const [resendToken, setResendToken] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return; // initial state already 'failed' (see above)
    let cancelled = false;
    (async () => {
      try {
        const res = await api.verifyEmail(token);
        if (cancelled) return;
        setEmail(res.email);
        setState('done');
      } catch {
        if (!cancelled) setState('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function resend(event: React.FormEvent) {
    event.preventDefault();
    try {
      const res = await api.resendVerification(resendEmail);
      setResent(true);
      if (res.verificationToken) setResendToken(res.verificationToken);
    } catch {
      setResent(true); // enumeration-safe: same message either way
    }
  }

  return (
    <div className="mx-auto w-full max-w-md pb-16 pt-6 sm:pt-14">
      <div className="text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-sc-sm focus-visible:outline-2 focus-visible:outline-sc-brand-emerald" aria-label="SpaceCadet home">
          <LogoMark size={36} />
          <span className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
            Space<span className="sc-gradient-text">Cadet</span>
          </span>
        </Link>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Verify your email</h1>
      </div>

      <div className="sc-card sc-dialog-in mt-7 p-6 shadow-sc-sm">
        {state === 'checking' ? (
          <p className="flex items-center gap-2.5 text-[15px] text-sc-neutral-700" role="status">
            <span className="sc-skeleton h-5 w-5 shrink-0 rounded-[2px]" aria-hidden="true" />
            Checking your verification link…
          </p>
        ) : state === 'done' ? (
          <div className="space-y-4">
            <p className="flex items-start gap-2.5 text-[15px] leading-relaxed text-sc-neutral-800" role="status">
              <IconCheck size={19} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
              <span>
                <strong>{email} is verified.</strong> You are all set — sign in (or continue) to use your account.
              </span>
            </p>
            <Link href="/space" className="sc-btn-primary w-full">Go to My SpaceCadet</Link>
            <Link href="/login" className="sc-btn-ghost w-full">Sign in</Link>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="flex items-start gap-2.5 text-[15px] leading-relaxed text-sc-neutral-800" role="alert">
              <IconAlert size={19} className="mt-0.5 shrink-0 text-sc-danger" aria-hidden="true" />
              <span>
                <strong>This verification link is invalid or has expired.</strong> Links are single-use and last 24 hours.
              </span>
            </p>
            {resent ? (
              <p className="text-sm leading-relaxed text-sc-neutral-700" role="status">
                If an account exists for that email, a fresh verification link is on its way.
                {resendToken ? (
                  <>
                    {' '}Dev mode link:{' '}
                    <Link
                      href={`/verify-email?token=${encodeURIComponent(resendToken)}`}
                      className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                    >
                      verify now
                    </Link>
                  </>
                ) : null}
              </p>
            ) : (
              <form onSubmit={resend} className="space-y-3">
                <div>
                  <label htmlFor="resendEmail" className="sc-label">Email to re-verify</label>
                  <input id="resendEmail" type="email" required className="sc-input" value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} autoComplete="email" />
                </div>
                <button type="submit" className="sc-btn-primary w-full">Resend verification email</button>
              </form>
            )}
          </div>
        )}
      </div>

      <p className="mt-6 text-center">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-sc-neutral-600 transition-colors hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          <IconChevronLeft size={15} aria-hidden="true" />
          Back to the marketplace
        </Link>
      </p>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-md pt-14" aria-busy="true">
          <div className="sc-skeleton h-48 w-full" />
        </div>
      }
    >
      <VerifyInner />
    </Suspense>
  );
}
