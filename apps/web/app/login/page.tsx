'use client';

/** Sign-in (SPEC §6.1 ID-001). Dev adapter accounts are shown for Preview;
 *  production IdP (ADR-002) replaces this form without changing the session
 *  shape consumed by the workspaces. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';
import { saveSession } from '../../lib/session';

const DEMO_ACCOUNTS = [
  { email: 'zuhura@spacecadet.example', label: 'Customer (Zuhura)' },
  { email: 'seller@spacecadet.example', label: 'Demo seller — Lakeview Stays' },
  { email: 'admin@spacecadet.example', label: 'Platform admin (ops)' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('zuhura@spacecadet.example');
  const [password, setPassword] = useState('demo-password-123');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.login(email, password);
      // Fetch staff roles for the ops link decision.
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
      router.push(staffRoles.length > 0 ? '/ops' : '/space');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-[#0b2a4a]">Sign in to SpaceCadet</h1>
      <p className="mt-1 text-sm text-slate-600">
        One account for buying, renting and selling. Public browsing never requires sign-in.
      </p>
      <form onSubmit={submit} className="sc-card mt-5 space-y-4 p-5">
        <div>
          <label htmlFor="email" className="text-sm font-semibold">Email</label>
          <input id="email" type="email" required className="sc-input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-semibold">Password</label>
          <input id="password" type="password" required className="sc-input mt-1" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
        <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="sc-card mt-4 bg-[#f6f1e7] p-4">
        <h2 className="text-sm font-semibold text-[#0b2a4a]">Demo accounts (password: demo-password-123)</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {DEMO_ACCOUNTS.map((acct) => (
            <li key={acct.email}>
              <button
                type="button"
                className="font-medium text-[#0e7c7b] hover:underline"
                onClick={() => setEmail(acct.email)}
              >
                {acct.label}
              </button>{' '}
              <span className="text-slate-600">— {acct.email}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Local dev adapter only (ADR-002). Production uses the selected identity provider with MFA for staff.
        </p>
      </div>
    </div>
  );
}
