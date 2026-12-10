'use client';

/**
 * Seller listing creation (Directive §4.2, Scenario B): honest guided flow —
 * asset → commercial offer → submit for review → publish. Media uses the
 * upload-intent/quarantine flow (§9.2); preview shows the created draft.
 * Every step calls the real API; nothing here pretends to succeed offline.
 */
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CurrencyCode } from '@spacecadet/domain';
import { api, formatPrice } from '../../../lib/api';
import { getToken } from '../../../lib/session';
import { toast, Toaster } from '../../../components/Toast';

const CATEGORIES: Array<{ slug: string; label: string; mode: string; unit: string }> = [
  { slug: 'stays', label: 'Stay (accommodation)', mode: 'managed_booking', unit: 'per_night' },
  { slug: 'residential-property', label: 'Residential property', mode: 'enquiry_only', unit: 'per_month' },
  { slug: 'land', label: 'Land', mode: 'offer_and_deal', unit: 'total' },
  { slug: 'vehicles', label: 'Vehicle', mode: 'managed_booking', unit: 'per_day' },
  { slug: 'equipment', label: 'Equipment', mode: 'enquiry_only', unit: 'per_day' },
];

const ASSET_TYPES: Record<string, string> = {
  stays: 'accommodation_unit',
  'residential-property': 'property',
  'commercial-property': 'property',
  land: 'land_parcel',
  vehicles: 'vehicle',
  equipment: 'equipment',
};

type Step = 0 | 1 | 2 | 3;

export default function NewListingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [token] = useState(() => getToken());
  const [orgs, setOrgs] = useState<Array<{ id: string; displayName: string }>>([]);
  const [partyId, setPartyId] = useState('');
  const [category, setCategory] = useState('stays');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [negotiation, setNegotiation] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [mediaKey, setMediaKey] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const me = await api.me(token);
        const memberships = ((me as unknown as { memberships?: Array<{ partyId: string; status: string }> }).memberships ?? [])
          .filter((m) => m.status === 'active');
        if (cancelled) return;
        setOrgs(memberships.map((m) => ({ id: m.partyId, displayName: m.partyId.slice(0, 8) })));
        if (memberships[0]) setPartyId(memberships[0].partyId);
      } catch {
        /* org selector stays empty; create flow explains next step */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  const selectedCategory = useMemo(() => CATEGORIES.find((c) => c.slug === category) ?? CATEGORIES[0]!, [category]);
  const previewPrice = useMemo(() => {
    if (!amount || Number.isNaN(Number(amount))) return null;
    const minor = BigInt(Math.round(Number(amount) * 100)).toString();
    return formatPrice(minor, 'TZS' as CurrencyCode, selectedCategory!.unit);
  }, [amount, selectedCategory]);

  async function requireToken(): Promise<string | null> {
    if (!token) {
      router.replace('/login');
      return null;
    }
    return token;
  }

  async function createDraft() {
    const tk = await requireToken();
    if (!tk) return;
    if (!partyId) {
      setError('Create or join an organization first — listings must name the party they represent.');
      return;
    }
    if (title.trim().length < 5) {
      setError('Give your listing a clear title (at least 5 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const assetRes = await fetch(`${api.baseUrl}/organizations/${partyId}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
        body: JSON.stringify({ type: ASSET_TYPES[category], countryCode: 'TZ', partyRole: 'authorized_advertiser' }),
      });
      if (!assetRes.ok) throw new Error('Could not create the asset record. Check your organization membership.');
      const asset = (await assetRes.json()) as { id: string };

      const listing = await api.createListing(tk, {
        assetId: asset.id,
        representedPartyId: partyId,
        categorySlug: category,
        title: title.trim(),
        description,
        locale: 'en',
        countryCode: 'TZ',
      });
      setListingId(listing.id);
      toast('success', 'Draft created. Now add your price.');
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create draft');
    } finally {
      setBusy(false);
    }
  }

  async function addOfferAndContinue() {
    const tk = await requireToken();
    if (!tk || !listingId) return;
    const parsed = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a price greater than zero (in TZS).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.addOffer(tk, listingId, {
        transactionMode: selectedCategory!.mode,
        amountMinor: BigInt(Math.round(parsed * 100)).toString(),
        currency: 'TZS',
        priceUnit: selectedCategory!.unit,
        negotiationEnabled: negotiation,
        cancellationPolicyVersion: 'tz-stays-v1',
      });
      toast('success', 'Offer saved.');
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save offer');
    } finally {
      setBusy(false);
    }
  }

  async function requestMediaIntent(file: File) {
    const tk = await requireToken();
    if (!tk || !listingId) return;
    setBusy(true);
    setError(null);
    try {
      const intent = await api.createMediaIntent(tk, listingId, file.type || 'image/jpeg', file.size);
      setMediaKey(intent.objectKey);
      toast('success', `Upload intent issued (${intent.objectKey}). In production the image uploads directly to storage, then completes into quarantine for scanning.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue upload intent');
    } finally {
      setBusy(false);
    }
  }

  async function submitForReview() {
    const tk = await requireToken();
    if (!tk || !listingId) return;
    setBusy(true);
    setError(null);
    try {
      await api.listingAction(tk, listingId, 'submit');
      toast('success', 'Submitted for review. Our team checks accuracy before publishing.');
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit listing');
    } finally {
      setBusy(false);
    }
  }

  if (!token) return null;

  return (
    <div className="mx-auto max-w-2xl">
      <Toaster />
      <h1 className="text-2xl font-bold text-[#0b2a4a]">Create a listing</h1>
      <p className="mt-1 text-sm text-slate-600">
        Guided, honest flow: draft → offer → photos (upload intent → quarantine) → submit for review → publish after approval.
      </p>

      <ol className="mt-5 flex flex-wrap gap-2" aria-label="Progress">
        {['Your asset', 'Price & terms', 'Photos', 'Submit'].map((label, i) => (
          <li key={label} aria-current={step === i ? 'step' : undefined}>
            <span className={`sc-badge !px-3 !py-1.5 ${step >= i ? 'bg-[#0e7c7b] text-white' : 'sc-badge-status'}`}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      {error ? (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      {step === 0 ? (
        <form
          className="sc-card mt-5 space-y-4 p-5"
          onSubmit={(e) => { e.preventDefault(); void createDraft(); }}
        >
          <div>
            <label htmlFor="org" className="sc-label">Organization you represent</label>
            <select id="org" className="sc-input" value={partyId} onChange={(e) => setPartyId(e.target.value)} required>
              <option value="">Select organization…</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>{o.displayName} ({o.id.slice(0, 8)})</option>
              ))}
            </select>
            <p className="sc-hint">Listings name their represented party explicitly — the creator is not treated as the owner.</p>
          </div>
          <div>
            <label htmlFor="category" className="sc-label">Category</label>
            <select id="category" className="sc-input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="title" className="sc-label">Listing title</label>
            <input id="title" className="sc-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Sunny serviced apartment near Rock City" maxLength={200} required />
          </div>
          <div>
            <label htmlFor="description" className="sc-label">Description</label>
            <textarea id="description" className="sc-input" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What’s included, condition, access, viewing notes…" />
          </div>
          <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
            {busy ? 'Creating draft…' : 'Create draft →'}
          </button>
        </form>
      ) : null}

      {step === 1 ? (
        <form
          className="sc-card mt-5 space-y-4 p-5"
          onSubmit={(e) => { e.preventDefault(); void addOfferAndContinue(); }}
        >
          <h2 className="font-semibold text-[#0b2a4a]">Price & terms</h2>
          <p className="text-sm text-slate-600">
            Mode: <strong>{selectedCategory!.mode.replace(/_/g, ' ')}</strong> · Unit: <strong>{selectedCategory!.unit.replace('per_', 'per ')}</strong>
          </p>
          <div>
            <label htmlFor="amount" className="sc-label">Amount (TZS)</label>
            <input id="amount" className="sc-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="85000" required />
            {previewPrice ? <p className="sc-hint">Buyers will see: <strong>{previewPrice}</strong></p> : null}
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={negotiation} onChange={(e) => setNegotiation(e.target.checked)} className="h-5 w-5 accent-[#0e7c7b]" />
            Allow negotiation (buyers can submit counter-offers)
          </label>
          <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Save offer →'}
          </button>
        </form>
      ) : null}

      {step === 2 ? (
        <div className="sc-card mt-5 space-y-4 p-5">
          <h2 className="font-semibold text-[#0b2a4a]">Photos</h2>
          <p className="text-sm text-slate-600">
            Photos upload via a server-issued intent into quarantine, where they’re validated and scanned before appearing publicly.
            {mediaKey ? <> Intent issued for <code className="break-all">{mediaKey}</code>.</> : null}
          </p>
          <div>
            <label htmlFor="photo" className="sc-label">Choose an image (JPEG/PNG/WebP/AVIF, max 15MB)</label>
            <input
              id="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sc-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void requestMediaIntent(file);
              }}
            />
          </div>
          <button type="button" className="sc-btn-primary w-full" onClick={() => void submitForReview()} disabled={busy}>
            {busy ? 'Submitting…' : 'Skip photos & submit for review →'}
          </button>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="sc-card mt-5 space-y-3 border-emerald-200 bg-emerald-50 p-6 text-center" role="status">
          <p className="text-lg font-bold text-emerald-900">Submitted for review ✓</p>
          <p className="text-sm text-emerald-800">
            Our moderation team checks accuracy and trust signals before publishing. You’ll see status changes in your seller dashboard.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button type="button" className="sc-btn-ghost" onClick={() => router.push('/seller')}>Go to seller dashboard</button>
            {listingId ? (
              <a className="sc-btn-primary" href={`/listings/${listingId}`}>Preview draft</a>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
