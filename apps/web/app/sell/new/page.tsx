'use client';

/**
 * Seller listing creation.
 *
 * Five steps, every one backed by the real API:
 *   0. You and the asset. Choose who you are listing as (yourself, or an
 *      organization you own/manage; one can be created inline and is
 *      selectable immediately), the category, title and description.
 *   1. Details. Category-specific specifications from the shared catalogue
 *      (`lib/listingSpecs.ts`), validated on the client and again by the
 *      API, persisted on the asset's typed detail table.
 *   2. Price and terms. Amount, unit, transaction mode, negotiation.
 *   3. Photos. Server-issued upload intent into quarantine.
 *   4. Review and submit. Live preview of the public listing card and the
 *      specification sheet buyers will see.
 *
 * Draft saving: after step 0 creates the draft, steps 1 and 2 can be
 * revisited; editing specifications requires a new draft in the current
 * API (documented limitation). Nothing here pretends to succeed offline.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CurrencyCode } from '@spacecadet/domain';
import { api, formatPrice, type OrgParty } from '../../../lib/api';
import { getToken } from '../../../lib/session';
import { toast, Toaster } from '../../../components/Toast';
import { OrganizationForm } from '../../../components/OrganizationForm';
import { SpecFields, type SpecValues } from '../../../components/SpecFields';
import { ListingCard } from '../../../components/ListingCard';
import {
  CATEGORY_INTRO,
  CATEGORY_SPECS,
  buildDetailsPayload,
  specRows,
  validateSpecs,
} from '../../../lib/listingSpecs';
import { IconAlert, IconBuilding, IconCheck, IconEye, IconUser } from '../../../components/icons';

const STEP_LABELS = ['You and the asset', 'Details', 'Price & terms', 'Photos', 'Review & submit'] as const;

type Step = 0 | 1 | 2 | 3 | 4;

export default function NewListingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [token] = useState(() => getToken());
  const [parties, setParties] = useState<OrgParty[]>([]);
  const [partyId, setPartyId] = useState('');
  const [category, setCategory] = useState('stays');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [specValues, setSpecValues] = useState<SpecValues>({});
  const [specErrors, setSpecErrors] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState('');
  const [negotiation, setNegotiation] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [mediaKey, setMediaKey] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await api.myOrganizations(token);
        if (cancelled) return;
        setParties(list);
        const personal = list.find((p) => p.kind === 'individual');
        setPartyId((personal ?? list[0])?.id ?? '');
      } catch {
        /* selector stays empty; the inline form explains the next step */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  const spec = useMemo(() => CATEGORY_SPECS[category] ?? CATEGORY_SPECS['stays']!, [category]);
  const selectedParty = useMemo(() => parties.find((p) => p.id === partyId), [parties, partyId]);
  const previewPrice = useMemo(() => {
    if (!amount || Number.isNaN(Number(amount))) return null;
    const minor = BigInt(Math.round(Number(amount) * 100)).toString();
    return formatPrice(minor, 'TZS' as CurrencyCode, spec.defaultUnit);
  }, [amount, spec]);

  const previewDetails = useMemo(
    () => buildDetailsPayload(category, specValues),
    [category, specValues],
  );
  const previewRows = useMemo(
    () => specRows(category, previewDetails as Record<string, unknown>),
    [category, previewDetails],
  );

  function setSpec(key: string, value: string | string[]) {
    setSpecValues((prev) => ({ ...prev, [key]: value }));
    setSpecErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function changeCategory(next: string) {
    setCategory(next);
    setSpecValues({});
    setSpecErrors({});
  }

  function handleOrgCreated(party: OrgParty) {
    setParties((prev) => [...prev.filter((p) => p.id !== party.id), party]);
    setPartyId(party.id);
  }

  async function requireToken(): Promise<string | null> {
    if (!token) {
      router.replace('/login');
      return null;
    }
    return token;
  }

  /** Step 1 → 2. Draft creation happens only after specs validate. */
  async function createDraftFromStep0() {
    const tk = await requireToken();
    if (!tk) return;
    if (!partyId) {
      setError('Choose who you are listing as, or create an organization first.');
      return;
    }
    if (!validateSpecsStep()) return;
    if (title.trim().length < 5) {
      setError('Give your listing a clear title (at least 5 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const asset = await api.createAsset(tk, partyId, {
        type: spec.assetType,
        countryCode: 'TZ',
        partyRole: 'authorized_advertiser',
        details: buildDetailsPayload(category, specValues),
      });
      const listing = await api.createListing(tk, {
        assetId: asset['id'] as string,
        representedPartyId: partyId,
        categorySlug: category,
        title: title.trim(),
        description,
        locale: 'en',
        countryCode: 'TZ',
      });
      setListingId(listing.id);
      setPreviewSlug(listing.slug ?? listing.id);
      toast('success', 'Draft created. Now add your price.');
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the draft');
    } finally {
      setBusy(false);
    }
  }

  /** Validate the specification fields before a draft is created, so a
   *  bad form never leaves an orphan draft behind. Errors render inline
   *  against their fields on the Details step. */
  function validateSpecsStep(): boolean {
    const errs = validateSpecs(category, specValues);
    setSpecErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('A few required details are missing. They are marked below.');
      return false;
    }
    setError(null);
    return true;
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
        transactionMode: spec.defaultMode,
        amountMinor: BigInt(Math.round(parsed * 100)).toString(),
        currency: 'TZS',
        priceUnit: spec.defaultUnit,
        negotiationEnabled: negotiation,
        cancellationPolicyVersion: 'tz-stays-v1',
      });
      toast('success', 'Offer saved.');
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the offer');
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
      toast('success', 'Upload started. The photo is checked before it appears publicly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the upload');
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
      toast('success', 'Submitted. We check accuracy and trust signals before publishing.');
      setSubmitted(true);
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the listing');
    } finally {
      setBusy(false);
    }
  }

  if (!token) return null;

  return (
    <div className="mx-auto max-w-3xl">
      <Toaster />
      <p className="text-sm font-semibold text-sc-brand-forest">For sellers</p>
      <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Create a listing</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-sc-neutral-600">
        Draft, add the details buyers check, set the price, then submit for a quick accuracy review.
        Your draft is saved the moment it is created.
      </p>

      <ol className="mt-6 flex flex-wrap gap-2" aria-label="Progress">
        {STEP_LABELS.map((label, i) => (
          <li key={label} aria-current={step === i ? 'step' : undefined}>
            <span
              className={`inline-flex min-h-9 items-center gap-1.5 border px-3.5 py-1.5 text-sm font-semibold ${
                step > i
                  ? 'bg-sc-success-soft text-sc-success border border-[#bfe3d3]'
                  : step === i
                    ? 'bg-sc-neutral-900 text-white'
                    : 'bg-sc-neutral-50 text-sc-neutral-500 border border-sc-neutral-200'
              }`}
            >
              {step > i ? <IconCheck size={15} aria-hidden="true" /> : null}
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      {error ? (
        <p className="mt-4 flex items-start gap-2 border border-sc-danger/30 bg-sc-danger-soft px-4 py-3 text-sm leading-relaxed text-sc-danger" role="alert">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      {/* ── Step 0/1: who, category, title, specs ─────────────────────── */}
      {step <= 1 ? (
        <form
          key={`step-${step}`}
          className="sc-card sc-step-in mt-5 space-y-6 p-5 sm:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 0) {
                // Step 0 collects identity, category and copy. Specifications
                // are collected (and validated) on the Details step.
                setError(null);
                setStep(1);
              } else {
                void createDraftFromStep0();
              }
            }}
        >
          {step === 0 ? (
            <>
              <fieldset>
                <legend className="sc-label !mb-2">Who are you listing as?</legend>
                {parties.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Listing party">
                    {parties.map((p) => {
                      const active = partyId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPartyId(p.id)}
                          className={`flex min-h-14 items-center gap-3 border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                            active
                              ? 'border-sc-brand-emerald bg-sc-brand-lime-50'
                              : 'border-sc-neutral-200 bg-white hover:border-sc-neutral-300'
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 ${
                              active ? 'bg-sc-brand-primary text-white' : 'bg-sc-neutral-100 text-sc-neutral-600'
                            }`}
                            aria-hidden="true"
                          >
                            {p.kind === 'individual' ? <IconUser size={18} /> : <IconBuilding size={18} />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold capitalize text-sc-neutral-900">
                              {p.displayName}
                            </span>
                            <span className="block text-xs capitalize text-sc-neutral-500">
                              {p.kind === 'individual' ? 'Personal account' : `Organization · ${p.role}`}
                            </span>
                          </span>
                          {active ? <IconCheck size={18} className="ml-auto shrink-0 text-sc-brand-emerald" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="bg-sc-neutral-50 px-3.5 py-3 text-sm leading-relaxed text-sc-neutral-600">
                    No account types found yet. Sign out and back in, or create an organization below to continue.
                  </p>
                )}
                <div className="mt-3">
                  <OrganizationForm onCreated={handleOrgCreated} />
                </div>
                <p className="sc-hint">
                  Listings always name the party they represent. Your personal account works without an organization;
                  choose one when the asset belongs to a business.
                </p>
              </fieldset>

              <div>
                <label htmlFor="category" className="sc-label">
                  Category <span className="text-sc-brand-emerald" aria-hidden="true">*</span>
                </label>
                <select
                  id="category"
                  className="sc-input"
                  value={category}
                  onChange={(e) => changeCategory(e.target.value)}
                >
                  {Object.entries(CATEGORY_INTRO).map(([slug, intro]) => (
                    <option key={slug} value={slug}>
                      {intro.title}
                    </option>
                  ))}
                </select>
                <p className="sc-hint">{CATEGORY_INTRO[category]?.blurb}</p>
              </div>

              <div>
                <label htmlFor="title" className="sc-label">
                  Listing title <span className="text-sc-brand-emerald" aria-hidden="true">*</span>
                </label>
                <input
                  id="title"
                  className="sc-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sunny serviced apartment near Rock City"
                  maxLength={200}
                  required
                />
              </div>

              <div>
                <label htmlFor="description" className="sc-label">
                  Description
                </label>
                <textarea
                  id="description"
                  className="sc-input"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is included, condition, access and viewing notes. Buyers read this closely."
                />
              </div>

              <button type="submit" className="sc-btn-primary w-full">
                Continue to details →
              </button>
            </>
          ) : (
            <>
              <div>
                <h2 className="font-display text-lg font-bold text-sc-neutral-900">
                  {CATEGORY_INTRO[category]?.title} details
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-sc-neutral-600">
                  Fields marked <span className="font-semibold text-sc-brand-emerald">*</span> are required.
                  Everything you add here appears on the public listing exactly as written.
                </p>
              </div>
              <SpecFields
                categorySlug={category}
                values={specValues}
                errors={specErrors}
                onChange={setSpec}
              />
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  className="sc-btn-ghost"
                  onClick={() => setStep(0)}
                  disabled={busy}
                >
                  ← Back
                </button>
                <button type="submit" className="sc-btn-primary flex-1 sm:flex-none sm:px-8" disabled={busy}>
                  {busy ? 'Creating draft…' : 'Save draft →'}
                </button>
              </div>
            </>
          )}
        </form>
      ) : null}

      {/* ── Step 2: price and terms ────────────────────────────────────── */}
      {step === 2 ? (
        <form
          className="sc-card sc-step-in mt-5 space-y-4 p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void addOfferAndContinue();
          }}
        >
          <h2 className="font-display text-lg font-bold text-sc-neutral-900">Price &amp; terms</h2>
          <p className="text-sm leading-relaxed text-sc-neutral-600">
            {CATEGORY_INTRO[category]?.title} listings use{' '}
            <strong className="text-sc-neutral-900">
              {spec.defaultMode === 'managed_booking'
                ? 'book online'
                : spec.defaultMode === 'offer_and_deal'
                  ? 'make an offer'
                  : 'enquiry'}
            </strong>{' '}
            as the default transaction. Buyers always see the price with its unit.
          </p>
          <div>
            <label htmlFor="amount" className="sc-label">
              Amount (TZS) <span className="text-sc-brand-emerald" aria-hidden="true">*</span>
            </label>
            <input
              id="amount"
              className="sc-input"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="85000"
              required
            />
            {previewPrice ? (
              <p className="sc-hint">
                Buyers will see: <strong className="tnum text-sc-neutral-800">{previewPrice}</strong>
              </p>
            ) : null}
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-sc-neutral-800">
            <input
              type="checkbox"
              checked={negotiation}
              onChange={(e) => setNegotiation(e.target.checked)}
              className="h-5 w-5 accent-sc-brand-emerald"
            />
            Allow negotiation (buyers can submit counter-offers)
          </label>
          <button type="submit" className="sc-btn-primary w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Save offer →'}
          </button>
        </form>
      ) : null}

      {/* ── Step 3: photos ─────────────────────────────────────────────── */}
      {step === 3 ? (
        <div className="sc-card sc-step-in mt-5 space-y-4 p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-sc-neutral-900">Photos</h2>
          <p className="text-sm leading-relaxed text-sc-neutral-600">
            Uploads are checked for safety and quality before they appear publicly. Listings with clear
            photos get more enquiries.
            {mediaKey ? (
              <>
                {' '}
                Upload reference: <code className="break-all text-sc-neutral-800">{mediaKey}</code>.
              </>
            ) : null}
          </p>
          <div>
            <label htmlFor="photo" className="sc-label">
              Choose an image (JPEG, PNG, WebP or AVIF, up to 15MB)
            </label>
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
          <button
            type="button"
            className="sc-btn-primary w-full"
            onClick={() => void submitForReview()}
            disabled={busy}
          >
            {busy ? 'Submitting…' : mediaKey ? 'Continue to review →' : 'Skip photos and continue →'}
          </button>
        </div>
      ) : null}

      {/* ── Step 4: review, preview, submit ────────────────────────────── */}
      {step === 4 ? (
        <div className="sc-step-in mt-5 space-y-5">
          {submitted ? (
            <div className="sc-card space-y-3 !border-[#bfe3d3] bg-sc-success-soft p-6 text-center" role="status">
              <span className="mx-auto flex h-12 w-12 items-center justify-center border border-sc-neutral-200 bg-white text-sc-success shadow-sc-xs" aria-hidden="true">
                <IconCheck size={24} />
              </span>
              <p className="font-display text-lg font-bold text-sc-neutral-900">Submitted for review</p>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-sc-neutral-700">
                We check accuracy and trust signals before publishing. Status changes appear in your
                seller dashboard.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                <button type="button" className="sc-btn-ghost" onClick={() => router.push('/seller')}>
                  Seller dashboard
                </button>
                {listingId ? (
                  <Link className="sc-btn-primary" href={`/listings/${listingId}`}>
                    Preview the listing
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <div className="sc-card p-5 sm:p-6">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                  <IconEye size={19} className="text-sc-brand-emerald" aria-hidden="true" />
                  Preview before you submit
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-sc-neutral-600">
                  This is how buyers will see it. Details are your own statements; SpaceCadet does not
                  claim to have verified them independently.
                </p>
                <div className="mt-5 grid items-start gap-6 sm:grid-cols-[280px_1fr]">
                  {listingId ? (
                    <ListingCard
                      listing={{
                        id: listingId,
                        slug: previewSlug,
                        title: title.trim() || 'Untitled listing',
                        description,
                        categorySlug: category,
                        status: 'draft',
                        countryCode: 'TZ',
                        locale: 'en',
                        publishedAt: null,
                        offers: amount
                          ? [
                              {
                                id: 'preview-offer',
                                transactionMode: spec.defaultMode as never,
                                amountMinor: BigInt(Math.round(Number(amount.replace(/,/g, '')) * 100 || 0)).toString(),
                                currency: 'TZS' as CurrencyCode,
                                priceUnit: spec.defaultUnit,
                                negotiationEnabled: negotiation,
                              },
                            ]
                          : [],
                        assetId: listingId,
                      }}
                      locale="en"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-sc-neutral-500">
                      Listed as {selectedParty?.kind === 'organization' ? 'an organization' : 'an individual'}
                    </p>
                    <p className="mt-1 font-semibold text-sc-neutral-900">
                      {selectedParty?.displayName ?? 'Your account'}
                      {selectedParty?.kind === 'organization' ? (
                        <span className="ml-2 border border-sc-brand-lime-300 bg-sc-brand-lime-50 px-2 py-0.5 text-xs font-semibold text-sc-brand-forest">
                          Organization
                        </span>
                      ) : null}
                    </p>
                    {previewRows.length > 0 ? (
                      <dl className="mt-4 divide-y divide-sc-neutral-100">
                        {previewRows.map((row) => (
                          <div key={row.label} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                            <dt className="shrink-0 text-sc-neutral-500">{row.label}</dt>
                            <dd className="tnum text-right font-medium text-sc-neutral-900">{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="mt-3 text-sm text-sc-neutral-500">No specification details were added.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  className="sc-btn-primary flex-1 sm:flex-none sm:px-8"
                  onClick={() => void submitForReview()}
                  disabled={busy}
                >
                  {busy ? 'Submitting…' : 'Submit for review'}
                </button>
                <button
                  type="button"
                  className="sc-btn-ghost"
                  onClick={() => router.push('/seller')}
                  disabled={busy}
                >
                  Save as draft for now
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
