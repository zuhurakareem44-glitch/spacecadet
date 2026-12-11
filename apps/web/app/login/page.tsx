'use client';

/**
 * Sign-in — focused-flow surface. The app shell renders NO marketplace
 * header, footer, or bottom navigation here: compact branding, hairline
 * panel, restrained lime highlights, and a quiet way back. Credentials
 * are always user-typed (never prefilled); the production IdP (ADR-002)
 * backs this form without changing the session shape the other
 * workspaces consume.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';
import { saveSession } from '../../lib/session';
import { IconAlert, IconChevronLeft } from '../../components/icons';
import { LogoMark } from '../../components/icons';

const GOOGLE_CLIENT_ID = process.env['NEXT_PUBLIC_GOOGLE_CLIENT_ID'] ?? '';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (res: { credential: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleButtonRef = useRef<HTMLDivElement>(null);

  const finishSignIn = useCallback(
    async (accessToken: string, user: { id: string; email: string; displayName: string }) => {
      let staffRoles: string[] = [];
      try {
        const me = await api.me(accessToken);
        staffRoles = me.staffRoles ?? [];
      } catch {
        /* non-fatal */
      }
      saveSession(accessToken, {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        staffRoles,
      });
      router.push(staffRoles.length > 0 ? '/ops' : '/space');
      router.refresh();
    },
    [router],
  );

  // Google Identity Services button (only when a client id is configured;
  // the button simply doesn't render in unconfigured environments).
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleButtonRef.current) return;
    let cancelled = false;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      if (cancelled || !window.google || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          void (async () => {
            setError(null);
            try {
              const res = await api.googleLogin(response.credential);
              await finishSignIn(res.accessToken, res.user);
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'Google sign-in failed. Please use your email and password.',
              );
            }
          })();
        },
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        width: 320,
      });
    };
    document.head.appendChild(script);
    return () => {
      cancelled = true;
      script.remove();
    };
  }, [finishSignIn]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.login(email, password);
      await finishSignIn(res.accessToken, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative mx-auto w-full max-w-md overflow-x-clip pb-16 pt-6 sm:pt-14">
      {/* Quiet dimensional backdrop — hairline grid + lime wash, clipped */}
      <div className="sc-grid-bg pointer-events-none absolute inset-x-[-100%] top-[-6rem] -z-10 h-[120%] opacity-60 [mask-image:radial-gradient(ellipse_55%_60%_at_50%_35%,black,transparent)]" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-10 -z-10 h-56 w-[30rem] max-w-[90vw] -translate-x-1/2 rounded-full" style={{ background: 'radial-gradient(ellipse at center, rgba(197,243,107,0.35) 0%, transparent 70%)' }} aria-hidden="true" />

      <div className="text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-sc-sm focus-visible:outline-2 focus-visible:outline-sc-brand-emerald" aria-label="SpaceCadet home">
          <LogoMark size={36} />
          <span className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
            Space<span className="sc-gradient-text">Cadet</span>
          </span>
        </Link>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Sign in</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-sc-neutral-600">
          One account for buying, renting and selling. Public browsing never requires sign-in.
        </p>
      </div>

      <form onSubmit={submit} className="sc-card sc-dialog-in mt-7 space-y-4 p-6 shadow-sc-sm">
        <div>
          <label htmlFor="email" className="sc-label">Email</label>
          <input id="email" type="email" required className="sc-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
        </div>
        <div>
          <label htmlFor="password" className="sc-label">Password</label>
          <input id="password" type="password" required className="sc-input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Your password" />
        </div>
        {error ? (
          <p className="flex items-start gap-2 bg-sc-danger-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-danger" role="alert">
            <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
        <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="text-right text-sm">
          <Link href="/forgot-password" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
            Forgot your password?
          </Link>
        </p>
      </form>

      {GOOGLE_CLIENT_ID ? (
        <div className="mt-4">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-sc-neutral-200" />
            <span className="text-xs font-semibold uppercase tracking-wide text-sc-neutral-400">or</span>
            <span className="h-px flex-1 bg-sc-neutral-200" />
          </div>
          <div ref={googleButtonRef} className="mt-3 flex justify-center" aria-label="Sign in with Google" />
        </div>
      ) : null}

      <p className="mt-4 text-center text-sm text-sc-neutral-600">
        New to SpaceCadet?{' '}
        <Link href="/register" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          Create an account
        </Link>
      </p>

      <p className="mt-6 text-center">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-sc-neutral-600 transition-colors hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          <IconChevronLeft size={15} aria-hidden="true" />
          Back to the marketplace
        </Link>
      </p>
    </div>
  );
}
