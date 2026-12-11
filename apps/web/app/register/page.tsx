'use client';

/**
 * Create account — choose your account type first:
 *   Customer  browse, save, book, enquire. Can also list as yourself.
 *   Seller    everything above, plus a business identity on listings.
 *             Seller accounts are approved by a SpaceCadet administrator
 *             before listings can be published (drafts are fine).
 *
 * After signup we send a verification email (dev adapter: the link is
 * shown on-screen so local flows complete). Google sign-in is offered
 * on the login page; Google accounts arrive email-verified.
 */
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '../../lib/api';
import { saveSession } from '../../lib/session';
import { IconAlert, IconBuilding, IconCheck, IconChevronLeft, IconUser, LogoMark } from '../../components/icons';

function RegisterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accountKind, setAccountKind] = useState<'customer' | 'seller'>('customer');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);

  const googleToken = searchParams.get('googleToken');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.register({
        email,
        password,
        displayName,
        phone: phone.trim() || undefined,
        accountKind,
        businessName: accountKind === 'seller' && businessName.trim() ? businessName.trim() : undefined,
      });
      let staffRoles: string[] = [];
      try {
        const me = await api.me(res.accessToken);
        staffRoles = me.staffRoles ?? [];
      } catch {
        /* non-fatal */
      }
      saveSession(res.accessToken, {
        id: res.user.id,
        email: res.user.email,
        displayName: res.user.displayName,
        staffRoles,
      });
      if (res.verificationToken) {
        setVerificationToken(res.verificationToken);
        setCreatedEmail(email);
      } else {
        router.push(staffRoles.length > 0 ? '/ops' : '/space');
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account');
    } finally {
      setBusy(false);
    }
  }

  const kindOption = (
    kind: 'customer' | 'seller',
    title: string,
    blurb: string,
    icon: React.ReactNode,
  ) => {
    const active = accountKind === kind;
    return (
      <button
        key={kind}
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => setAccountKind(kind)}
        className={`flex min-h-16 items-start gap-3 border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
          active
            ? 'border-sc-brand-emerald bg-sc-brand-lime-50'
            : 'border-sc-neutral-200 bg-white hover:border-sc-neutral-300'
        }`}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
            active ? 'border-sc-brand-emerald bg-sc-brand-primary text-white' : 'border-sc-neutral-200 bg-sc-neutral-100 text-sc-neutral-600'
          }`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-sc-neutral-900">{title}</span>
          <span className="mt-0.5 block text-sm leading-relaxed text-sc-neutral-600">{blurb}</span>
        </span>
        {active ? <IconCheck size={18} className="mt-1 shrink-0 text-sc-brand-emerald" aria-hidden="true" /> : null}
      </button>
    );
  };

  return (
    <div className="relative mx-auto w-full max-w-md overflow-x-clip pb-16 pt-6 sm:pt-14">
      <div className="sc-grid-bg pointer-events-none absolute inset-x-[-100%] top-[-6rem] -z-10 h-[120%] opacity-60 [mask-image:radial-gradient(ellipse_55%_60%_at_50%_35%,black,transparent)]" aria-hidden="true" />

      <div className="text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-sc-sm focus-visible:outline-2 focus-visible:outline-sc-brand-emerald" aria-label="SpaceCadet home">
          <LogoMark size={36} />
          <span className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
            Space<span className="sc-gradient-text">Cadet</span>
          </span>
        </Link>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Create your account</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-sc-neutral-600">
          One account for buying, renting and selling. Public browsing never requires sign-in.
        </p>
      </div>

      {verificationToken && createdEmail ? (
        <div className="sc-card sc-dialog-in mt-7 space-y-4 border-sc-brand-lime-100 bg-sc-brand-lime-50 p-6" role="status">
          <p className="flex items-start gap-2.5 text-[15px] leading-relaxed text-sc-neutral-800">
            <IconCheck size={18} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
            <span>
              <strong>Account created for {createdEmail}.</strong>{' '}
              {accountKind === 'seller'
                ? 'Your seller application is with our team for approval — you can prepare drafts now, and publishing opens once an administrator approves.'
                : 'We sent a verification email — confirm your address to finish setting up.'}
            </span>
          </p>
          <p className="text-sm leading-relaxed text-sc-neutral-600">
            Dev mode link (in production this arrives by email):
          </p>
          <Link
            href={`/verify-email?token=${encodeURIComponent(verificationToken)}`}
            className="sc-btn-primary w-full"
          >
            Verify my email
          </Link>
          <button
            type="button"
            className="sc-btn-ghost w-full"
            onClick={() => {
              router.push('/space');
              router.refresh();
            }}
          >
            Continue to My SpaceCadet
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="sc-card sc-dialog-in mt-7 space-y-4 p-6 shadow-sc-sm">
          <fieldset>
            <legend className="sc-label !mb-2">I am creating a…</legend>
            <div className="grid gap-2.5" role="radiogroup" aria-label="Account type">
              {kindOption(
                'customer',
                'Customer account',
                'Browse, save listings, book stays and hires, send enquiries and offers. You can also list items as yourself.',
                <IconUser size={19} />,
              )}
              {kindOption(
                'seller',
                'Seller account',
                'Everything in Customer, plus trading under a business name. A SpaceCadet administrator approves seller accounts before you can publish listings.',
                <IconBuilding size={19} />,
              )}
            </div>
          </fieldset>

          {accountKind === 'seller' ? (
            <div>
              <label htmlFor="businessName" className="sc-label">Business name (shown to reviewers)</label>
              <input id="businessName" className="sc-input" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Lakeview Stays Ltd" maxLength={200} />
            </div>
          ) : null}

          <div>
            <label htmlFor="displayName" className="sc-label">Full name</label>
            <input id="displayName" type="text" required className="sc-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" />
          </div>
          <div>
            <label htmlFor="email" className="sc-label">Email</label>
            <input id="email" type="email" required className="sc-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <p className="sc-hint">We send a verification link to this address.</p>
          </div>
          <div>
            <label htmlFor="password" className="sc-label">Password</label>
            <input id="password" type="password" required minLength={8} className="sc-input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <p className="sc-hint">At least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="phone" className="sc-label">Phone (optional)</label>
            <input id="phone" type="tel" className="sc-input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+255 754 000 000" />
          </div>

          {googleToken ? (
            <p className="bg-sc-warning-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-warning" role="status">
              Google sign-in needs the API to have GOOGLE_CLIENT_ID configured. You can finish with email and password instead.
            </p>
          ) : null}

          {error ? (
            <p className="flex items-start gap-2 bg-sc-danger-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-danger" role="alert">
              <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : null}

          <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
            {busy ? 'Creating…' : accountKind === 'seller' ? 'Create seller account' : 'Create account'}
          </button>

          <p className="text-center text-sm text-sc-neutral-600">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
              Sign in
            </Link>
          </p>
        </form>
      )}

      <p className="mt-6 text-center">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-sc-neutral-600 transition-colors hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          <IconChevronLeft size={15} aria-hidden="true" />
          Back to the marketplace
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-md pt-14" aria-busy="true">
          <div className="sc-skeleton h-64 w-full" />
        </div>
      }
    >
      <RegisterInner />
    </Suspense>
  );
}
