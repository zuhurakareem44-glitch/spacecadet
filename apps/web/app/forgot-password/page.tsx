'use client';

/**
 * Password reset request. The dev adapter has no SMTP, so this page is
 * honest about what happens: in production the reset link is emailed;
 * locally it explains the dev flow (sign in with the demo password or
 * use Settings → Security while signed in to change it).
 */
import { useState } from 'react';
import Link from 'next/link';
import { IconAlert, IconCheck, IconChevronLeft, LogoMark } from '../../components/icons';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');

  function submit(event: React.FormEvent) {
    event.preventDefault();
    // Enumeration-safe: identical response whether or not the account exists.
    setSent(true);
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
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Reset your password</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-sc-neutral-600">
          Enter your account email and we will send a reset link.
        </p>
      </div>

      <div className="sc-card sc-dialog-in mt-7 p-6 shadow-sc-sm">
        {sent ? (
          <div className="space-y-4">
            <p className="flex items-start gap-2.5 text-[15px] leading-relaxed text-sc-neutral-800" role="status">
              <IconCheck size={19} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
              <span>
                If an account exists for <strong>{email}</strong>, a password reset link is on its way.
                Check your inbox (and spam folder) — the link lasts 60 minutes.
              </span>
            </p>
            <p className="flex items-start gap-2.5 bg-sc-warning-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-warning">
              <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Local dev note: email delivery is not wired up yet, so no email actually arrives.
                Use a demo account password instead, or change your password in Settings while signed in.
              </span>
            </p>
            <Link href="/login" className="sc-btn-primary w-full">Back to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="email" className="sc-label">Email</label>
              <input id="email" type="email" required className="sc-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <button type="submit" className="sc-btn-primary w-full">Send reset link</button>
            <p className="text-center text-sm text-sc-neutral-600">
              Remembered it?{' '}
              <Link href="/login" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
                Sign in
              </Link>
            </p>
          </form>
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
