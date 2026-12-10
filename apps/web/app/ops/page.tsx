'use client';

/**
 * Operations workspace (SPEC §18.5, OPS-001…010): moderation queue, payments
 * & ledger visibility, verification queue, audit trail. Every API call is
 * staff-permission gated server-side; this UI only renders what the caller
 * is authorized to see. No impersonation (OPS-010).
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, formatPrice } from '../../lib/api';
import { getSessionUser, getToken, isOpsUser } from '../../lib/session';
import { toast, Toaster } from '../../components/Toast';

export default function OpsPage() {
  const router = useRouter();
  const [listings, setListings] = useState<Record<string, unknown>[]>([]);
  const [verification, setVerification] = useState<Record<string, unknown>[]>([]);
  const [payments, setPayments] = useState<Array<{ id: string; amountMinor: string; currency: string; status: string }>>([]);
  const [journal, setJournal] = useState<Array<{ id: string; memo: string; lines: Array<{ side: string; amountMinor: string; currency: string }> }>>([]);
  const [audit, setAudit] = useState<Record<string, unknown>[]>([]);
  const [reports, setReports] = useState<Awaited<ReturnType<typeof api.opsReports>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const user = getSessionUser();
  const opsAllowed = isOpsUser(user);

  useEffect(() => {
    const token = getToken();
    const u = getSessionUser();
    if (!token || !u) {
      router.replace('/login');
      return;
    }
    if (!isOpsUser(u)) {
      return; // surfaced during render below; no fetch without staff role
    }
    (async () => {
      try {
        const [l, v, p, j, a, r] = await Promise.all([
          api.opsListings(token).catch(() => []),
          api.opsVerification(token).catch(() => []),
          api.opsPayments(token).catch(() => []),
          api.opsJournal(token).catch(() => []),
          api.opsAudit(token).catch(() => ({ items: [] })),
          api.opsReports(token).catch(() => []),
        ]);
        setListings(l);
        setVerification(v);
        setPayments(p);
        setJournal(j);
        setAudit(a.items ?? []);
        setReports(r);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load operations data');
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  async function holdListing(listingId: string) {
    const token = getToken();
    if (!token) return;
    try {
      await api.moderationHold(token, listingId, 'ops_review');
      setListings((prev) => prev.map((l) => (l['id'] === listingId ? { ...l, status: 'moderation_hold' } : l)));
      toast('success', 'Listing hidden (history preserved).');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not hide listing');
    }
  }

  async function actOnReport(reportId: string, action: 'dismiss' | 'hide_listing' | 'reviewing') {
    const token = getToken();
    if (!token) return;
    try {
      const res = await api.reportAction(token, reportId, action);
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status: res.status } : r)));
      toast('success', `Report ${res.status}.`);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not action report');
    }
  }

  if (!user) return null;
  if (!opsAllowed) {
    return (
      <div className="sc-card border-red-200 bg-red-50 p-5" role="alert">
        <p className="font-semibold text-red-800">Operations access requires a staff role.</p>
        <p className="text-sm text-red-700">Sign in with the demo admin account (admin@spacecadet.example) to use this workspace.</p>
      </div>
    );
  }
  if (loading) return <p className="text-slate-600">Loading operations queue…</p>;

  return (
    <div className="space-y-8">
      <Toaster />
      <div>
        <h1 className="text-2xl font-bold text-[#0b2a4a]">SpaceCadet Operations</h1>
        <p className="text-sm text-slate-600">
          Moderation, finance and trust queues · signed in as {user.email} · every action audited (OPS-008)
        </p>
      </div>

      {error ? <p className="sc-card border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</p> : null}

      <section aria-labelledby="reports-heading">
        <h2 id="reports-heading" className="font-semibold text-[#0b2a4a]">Reports &amp; complaints queue</h2>
        {reports.length === 0 ? (
          <p className="sc-card mt-3 p-4 text-slate-700">No open reports.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="sc-card flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-52 flex-1">
                  <p className="font-medium">{r.reason}</p>
                  <p className="text-sm text-slate-600">
                    {r.details ?? '—'} · <span className="capitalize">{r.status.replace(/_/g, ' ')}</span> · {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="sc-btn-ghost !min-h-9 text-sm" onClick={() => void actOnReport(r.id, 'reviewing')}>Reviewing</button>
                  <button type="button" className="sc-btn-ghost !min-h-9 text-sm" onClick={() => void actOnReport(r.id, 'dismiss')}>Dismiss</button>
                  <button type="button" className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => void actOnReport(r.id, 'hide_listing')}>Hide listing</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mod-heading">
        <h2 id="mod-heading" className="font-semibold text-[#0b2a4a]">Listing moderation queue</h2>
        {listings.length === 0 ? (
          <p className="sc-card mt-3 p-4 text-slate-700">No listings returned for your permissions.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {listings.map((l, i) => (
              <li key={String(l['id'] ?? i)} className="sc-card flex flex-wrap items-center gap-3 p-3">
                <div>
                  <p className="font-medium">{String(l['title'] ?? l['categorySlug'] ?? 'Listing')}</p>
                  <p className="text-sm capitalize text-slate-600">{String(l['status']).replace(/_/g, ' ')} · {String(l['categorySlug'])}</p>
                </div>
                {String(l['status']) === 'published' ? (
                  <button type="button" className="ml-auto rounded-md border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => holdListing(String(l['id']))}>
                    Hide listing
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pay-heading">
        <h2 id="pay-heading" className="font-semibold text-[#0b2a4a]">Payments & ledger (sandbox)</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="sc-card p-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Payment intents</h3>
            {payments.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">No intents yet — captures post balanced journal entries here.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span>#{p.id.slice(0, 8)} · {p.status}</span>
                    <span className="font-semibold">{formatPrice(p.amountMinor, p.currency as never, 'total')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sc-card p-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Journal entries</h3>
            {journal.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">No entries yet.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {journal.slice(0, 6).map((e) => (
                  <li key={e.id}>
                    <p className="font-medium">{e.memo}</p>
                    <p className="text-slate-600">
                      {e.lines.map((ln) => `${ln.side} ${ln.amountMinor} ${ln.currency}`).join(' · ')}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="ver-heading">
        <h2 id="ver-heading" className="font-semibold text-[#0b2a4a]">Verification queue</h2>
        {verification.length === 0 ? (
          <p className="sc-card mt-3 p-4 text-slate-700">No verification cases submitted yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {verification.map((v, i) => (
              <li key={String(v['id'] ?? i)} className="sc-card p-3 text-sm">
                <span className="font-medium capitalize">{String(v['subject']).replace(/_/g, ' ')}</span> ·{' '}
                <span className="capitalize">{String(v['status'])}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="audit-heading">
        <h2 id="audit-heading" className="font-semibold text-[#0b2a4a]">Audit trail (latest)</h2>
        {audit.length === 0 ? (
          <p className="sc-card mt-3 p-4 text-slate-700">No audited actions yet.</p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {audit.slice(0, 12).map((a, i) => (
              <li key={String(a['id'] ?? i)} className="sc-card px-3 py-2">
                <span className="font-medium">{String(a['action'])}</span>{' '}
                <span className="text-slate-500">{String(a['resourceKind'])} · {new Date(String(a['createdAt'])).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
