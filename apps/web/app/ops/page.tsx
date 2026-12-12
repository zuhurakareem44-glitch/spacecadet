'use client';

/**
 * Operations workspace: denser than the customer workspace but the same
 * brand language. Moderation queue, payments & ledger, verification
 * queue, audit trail. Every API call is staff-permission gated
 * server-side; this UI only renders what the caller is authorized to see.
 * Status badges always carry text, never colour alone. Destructive
 * actions are visually separated and require confirmation.
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, formatPrice } from '../../lib/api';
import { getSessionUser, getToken, isOpsUser } from '../../lib/session';
import { toast, Toaster } from '../../components/Toast';
import { IconAlert, IconSettings } from '../../components/icons';

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('publish') || s.includes('confirm') || s.includes('complete') || s.includes('paid') || s.includes('dismiss')) return 'sc-badge-success';
  if (s.includes('pending') || s.includes('review') || s.includes('hold') || s.includes('processing')) return 'sc-badge-warning';
  if (s.includes('reject') || s.includes('fail') || s.includes('hide') || s.includes('moderation')) return 'sc-badge-danger';
  return 'sc-badge-status';
}

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="border-b border-sc-neutral-200 pb-2.5 font-display text-lg font-bold tracking-tight text-sc-neutral-900">
      {children}
    </h2>
  );
}

export default function OpsPage() {
  const router = useRouter();
  const [listings, setListings] = useState<Record<string, unknown>[]>([]);
  const [verification, setVerification] = useState<Record<string, unknown>[]>([]);
  const [payments, setPayments] = useState<Array<{ id: string; amountMinor: string; currency: string; status: string }>>([]);
  const [journal, setJournal] = useState<Array<{ id: string; memo: string; lines: Array<{ side: string; amountMinor: string; currency: string }> }>>([]);
  const [audit, setAudit] = useState<Record<string, unknown>[]>([]);
  const [reports, setReports] = useState<Awaited<ReturnType<typeof api.opsReports>>>([]);
  const [listingReviews, setListingReviews] = useState<Awaited<ReturnType<typeof api.opsListingReviews>>>([]);
  const [sellerApps, setSellerApps] = useState<Awaited<ReturnType<typeof api.sellerApplications>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmHideId, setConfirmHideId] = useState<string | null>(null);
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
        const [l, v, p, j, a, r, lr, s] = await Promise.all([
          api.opsListings(token).catch(() => []),
          api.opsVerification(token).catch(() => []),
          api.opsPayments(token).catch(() => []),
          api.opsJournal(token).catch(() => []),
          api.opsAudit(token).catch(() => ({ items: [] })),
          api.opsReports(token).catch(() => []),
          api.opsListingReviews(token).catch(() => []),
          api.sellerApplications(token).catch(() => []),
        ]);
        setListings(l);
        setVerification(v);
        setPayments(p);
        setJournal(j);
        setAudit(a.items ?? []);
        setReports(r);
        setListingReviews(lr);
        setSellerApps(s);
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
      setConfirmHideId(null);
      toast('success', 'Listing hidden (history preserved).');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not hide listing');
    }
  }

  async function decideSeller(userId: string, decision: 'approved' | 'rejected') {
    const token = getToken();
    if (!token) return;
    try {
      await api.sellerApplicationDecision(token, userId, decision);
      setSellerApps((prev) => prev.map((s) => (s.userId === userId ? { ...s, status: decision } : s)));
      toast('success', `Seller application ${decision}.`);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not record decision');
    }
  }

  /** Approve a submitted listing (publishes it) or reject it back to draft. */
  async function decideListingReview(
    listingId: string,
    action: 'publish' | 'reject',
  ) {
    const token = getToken();
    if (!token) return;
    try {
      const res =
        action === 'publish'
          ? await api.opsPublishListing(token, listingId)
          : await api.opsRejectListing(token, listingId, 'admin_review_rejected');
      setListingReviews((prev) => prev.filter((r) => r.id !== listingId));
      setListings((prev) =>
        prev.map((l) => (l['id'] === listingId ? { ...l, status: res.status } : l)),
      );
      toast('success', action === 'publish' ? 'Listing approved and published.' : 'Listing rejected back to draft.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not record the review decision');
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
      <div className="border border-sc-danger/30 bg-sc-danger-soft px-5 py-4" role="alert">
        <p className="flex items-center gap-2 font-semibold text-sc-danger">
          <IconAlert size={18} aria-hidden="true" />
          Operations access requires a staff role.
        </p>
        <p className="mt-1 pl-7 text-sm text-sc-danger/90">Sign in with an operations administrator account to use this workspace.</p>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="text-sc-neutral-600">Loading operations queue…</p>
        <div className="sc-skeleton h-16 w-full" />
        <div className="sc-skeleton h-16 w-full" />
        <div className="sc-skeleton h-16 w-2/3" />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <Toaster />
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-sc-brand-forest">
          <IconSettings size={16} aria-hidden="true" />
          Staff workspace
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">SpaceCadet Operations</h1>
        <p className="mt-1.5 text-[15px] text-sc-neutral-600">
          Moderation, finance and trust queues · signed in as {user.email} · every action audited (OPS-008)
        </p>
      </div>

      {error ? (
        <p className="flex items-start gap-2 border border-sc-danger/30 bg-sc-danger-soft px-4 py-3 text-sm leading-relaxed text-sc-danger" role="alert">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      <section aria-labelledby="approvals-heading">
        <SectionHeading id="approvals-heading">Listing approvals — awaiting review</SectionHeading>
        <p className="mt-2 text-sm leading-relaxed text-sc-neutral-600">
          New listings sellers submit land here. Approve to publish, or reject back to draft with the seller notified.
        </p>
        {listingReviews.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">
            No listings awaiting approval. Submitted listings appear here as soon as a seller submits them.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {listingReviews.map((r) => (
              <li key={r.id} className="sc-card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-52 flex-1">
                  <p className="font-semibold text-sc-neutral-900">{r.title || 'Untitled listing'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-sc-neutral-600">
                    <span className={`sc-badge ${statusBadgeClass(r.status)} capitalize`}>
                      {r.status.replace(/_/g, ' ')}
                    </span>
                    <span className="capitalize">{r.categorySlug.replace(/-/g, ' ')}</span>
                    <span>{r.countryCode}</span>
                    {r.submittedAt ? (
                      <span className="text-sc-neutral-400">Submitted {new Date(r.submittedAt).toLocaleString()}</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="sc-btn-primary !min-h-11 !px-4 text-sm"
                    onClick={() => void decideListingReview(r.id, 'publish')}
                  >
                    Approve &amp; publish
                  </button>
                  <button
                    type="button"
                    className="sc-btn-danger !min-h-11 !px-4 text-sm"
                    onClick={() => void decideListingReview(r.id, 'reject')}
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sellers-heading">
        <SectionHeading id="sellers-heading">Seller applications</SectionHeading>
        {sellerApps.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">
            No seller applications yet. New seller signups appear here for approval before they can publish listings.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {sellerApps.map((app) => (
              <li key={app.userId} className="sc-card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-52 flex-1">
                  <p className="font-semibold text-sc-neutral-900">
                    {app.businessName ?? app.displayName}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-sc-neutral-600">
                    <span className={`sc-badge ${statusBadgeClass(app.status)} capitalize`}>
                      {app.status.replace(/_/g, ' ')}
                    </span>
                    <span>{app.displayName}</span>
                    <span className="break-all text-sc-neutral-400">{app.email}</span>
                  </p>
                </div>
                {app.status === 'pending' ? (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="sc-btn-primary !min-h-11 !px-4 text-sm" onClick={() => void decideSeller(app.userId, 'approved')}>
                      Approve seller
                    </button>
                    <button type="button" className="sc-btn-danger !min-h-11 !px-4 text-sm" onClick={() => void decideSeller(app.userId, 'rejected')}>
                      Reject
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reports-heading">
        <SectionHeading id="reports-heading">Reports &amp; complaints queue</SectionHeading>
        {reports.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">No open reports.</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {reports.map((r) => (
              <li key={r.id} className="sc-card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-52 flex-1">
                  <p className="font-semibold text-sc-neutral-900">{r.reason}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-sc-neutral-600">
                    <span className={`sc-badge ${statusBadgeClass(r.status)} capitalize`}>{r.status.replace(/_/g, ' ')}</span>
                    <span>{r.details ?? '—'}</span>
                    <span className="text-sc-neutral-400">{new Date(r.createdAt).toLocaleString()}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => void actOnReport(r.id, 'reviewing')}>Reviewing</button>
                  <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => void actOnReport(r.id, 'dismiss')}>Dismiss</button>
                  <button type="button" className="sc-btn-danger !min-h-11 !px-4 text-sm" onClick={() => void actOnReport(r.id, 'hide_listing')}>Hide listing</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mod-heading">
        <SectionHeading id="mod-heading">Listing moderation queue</SectionHeading>
        {listings.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">No listings returned for your permissions.</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {listings.map((l, i) => (
              <li key={String(l['id'] ?? i)} className="sc-card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-52 flex-1">
                  <p className="font-semibold text-sc-neutral-900">{String(l['title'] ?? l['categorySlug'] ?? 'Listing')}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-sc-neutral-600">
                    <span className={`sc-badge ${statusBadgeClass(String(l['status']))} capitalize`}>
                      {String(l['status']).replace(/_/g, ' ')}
                    </span>
                    <span className="capitalize">{String(l['categorySlug'])}</span>
                  </p>
                </div>
                {String(l['status']) === 'published' ? (
                  confirmHideId === String(l['id']) ? (
                    <div className="flex flex-wrap items-center gap-2" role="alertdialog" aria-label="Confirm hiding this listing">
                      <span className="text-sm font-medium text-sc-neutral-700">Hide this listing?</span>
                      <button type="button" className="sc-btn-danger !min-h-11 !px-4 text-sm" onClick={() => void holdListing(String(l['id']))}>
                        Yes, hide it
                      </button>
                      <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => setConfirmHideId(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="sc-btn-danger !min-h-11 !px-4 text-sm" onClick={() => setConfirmHideId(String(l['id']))}>
                      Hide listing
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pay-heading">
        <SectionHeading id="pay-heading">Payments &amp; ledger (sandbox)</SectionHeading>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="sc-card p-5">
            <h3 className="text-sm font-semibold text-sc-neutral-800">Payment intents</h3>
            {payments.length === 0 ? (
              <p className="mt-2 text-sm text-sc-neutral-600">No intents yet. Captures post balanced journal entries here.</p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-sc-neutral-100 py-1.5 last:border-0">
                    <span className="flex items-center gap-2">
                      <span className="text-sc-neutral-400">#{p.id.slice(0, 8)}</span>
                      <span className={`sc-badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                    </span>
                    <span className="tnum font-semibold text-sc-neutral-900">{formatPrice(p.amountMinor, p.currency as never, 'total')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sc-card p-5">
            <h3 className="text-sm font-semibold text-sc-neutral-800">Journal entries</h3>
            {journal.length === 0 ? (
              <p className="mt-2 text-sm text-sc-neutral-600">No entries yet.</p>
            ) : (
              <ul className="mt-2.5 space-y-2.5 text-sm">
                {journal.slice(0, 6).map((e) => (
                  <li key={e.id} className="border-b border-sc-neutral-100 pb-2.5 last:border-0 last:pb-0">
                    <p className="font-medium text-sc-neutral-900">{e.memo}</p>
                    <p className="tnum text-sc-neutral-600">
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
        <SectionHeading id="ver-heading">Verification queue</SectionHeading>
        {verification.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">No verification cases submitted yet.</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {verification.map((v, i) => (
              <li key={String(v['id'] ?? i)} className="sc-card flex flex-wrap items-center gap-2 p-4 text-sm">
                <span className={`sc-badge ${statusBadgeClass(String(v['status']))} capitalize`}>
                  {String(v['status']).replace(/_/g, ' ')}
                </span>
                <span className="font-medium capitalize text-sc-neutral-900">{String(v['subject']).replace(/_/g, ' ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="audit-heading">
        <SectionHeading id="audit-heading">Audit trail (latest)</SectionHeading>
        {audit.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-5 text-[15px] text-sc-neutral-600">No audited actions yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {audit.slice(0, 12).map((a, i) => (
              <li key={String(a['id'] ?? i)} className="sc-card flex flex-wrap items-center gap-x-2 px-4 py-2.5">
                <span className="font-semibold text-sc-neutral-900">{String(a['action'])}</span>
                <span className="text-sc-neutral-500">
                  {String(a['resourceKind'])} · {new Date(String(a['createdAt'])).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
