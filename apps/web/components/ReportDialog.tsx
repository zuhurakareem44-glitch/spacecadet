'use client';

/** Report-a-listing dialog (designprofile §9.3): files into the moderation
 *  queue. Native <dialog> for focus semantics; Esc closes; focus returns
 *  to trigger. Discoverable but not visually dominant. */
import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';
import { IconFlag } from './icons';

const REASONS = [
  { value: 'suspect_fraud', en: 'Suspect fraud / scam', sw: 'Inashukiwa kuwa ulaghai' },
  { value: 'misleading_photos', en: 'Misleading photos', sw: 'Picha zinazopotosha' },
  { value: 'wrong_price', en: 'Wrong price', sw: 'Bei isiyo sahihi' },
  { value: 'already_sold', en: 'Already sold or rented', sw: 'Imeshauzwa au kukodishwa tayari' },
  { value: 'inappropriate', en: 'Inappropriate content', sw: 'Maudhui yasiyofaa' },
  { value: 'other', en: 'Other', sw: 'Nyingine' },
];

export function ReportDialog({ listingId, locale }: { listingId: string; locale: 'en' | 'sw' }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('suspect_fraud');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  function open() {
    dialogRef.current?.showModal();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const token = getToken();
    if (!token) {
      toast('error', locale === 'sw' ? 'Ingia kwanza ili kuripoti tangazo.' : 'Please sign in to report this listing.');
      return;
    }
    setBusy(true);
    try {
      await api.reportListing(token, listingId, reason, details || undefined);
      toast('success', locale === 'sw' ? 'Asante — ripoti yako imepokelewa na timu yetu ya usimamizi.' : 'Thank you — your report was received by our moderation team.');
      dialogRef.current?.close();
      setDetails('');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not file report');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={open} className="sc-chip min-h-11 text-sc-neutral-600">
        <IconFlag size={16} aria-hidden="true" />
        {locale === 'sw' ? 'Ripoti' : 'Report'}
      </button>
      <dialog
        ref={dialogRef}
        className="sc-menu-in w-[min(92vw,28rem)] rounded-sc-xl border border-sc-neutral-200 p-0 shadow-sc-overlay backdrop:bg-sc-neutral-900/30"
        aria-labelledby="report-title"
      >
        <form onSubmit={submit} className="space-y-4 p-6">
          <div>
            <h2 id="report-title" className="font-display text-lg font-bold text-sc-neutral-900">
              {locale === 'sw' ? 'Ripoti tangazo hili' : 'Report this listing'}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-sc-neutral-600">
              {locale === 'sw'
                ? 'Timu yetu itakagua. Tangazo linaweza kufichwa mara moja likiwa na hatari.'
                : 'Our team will review it. A listing can be hidden immediately if it poses a risk.'}
            </p>
          </div>
          <div>
            <label htmlFor="report-reason" className="sc-label">
              {locale === 'sw' ? 'Sababu' : 'Reason'}
            </label>
            <select id="report-reason" className="sc-input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{locale === 'sw' ? r.sw : r.en}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-details" className="sc-label">
              {locale === 'sw' ? 'Maelezo ya ziada (hiari)' : 'Extra details (optional)'}
            </label>
            <textarea
              id="report-details"
              className="sc-input"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={locale === 'sw' ? 'Kile unachokiona ni kibaya…' : 'What looks wrong…'}
            />
          </div>
          <div className="flex gap-2.5">
            <button type="submit" className="sc-btn-primary flex-1" disabled={busy}>
              {busy ? '…' : locale === 'sw' ? 'Tuma ripoti' : 'Send report'}
            </button>
            <button
              type="button"
              className="sc-btn-ghost"
              onClick={() => dialogRef.current?.close()}
            >
              {locale === 'sw' ? 'Ghairi' : 'Cancel'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
