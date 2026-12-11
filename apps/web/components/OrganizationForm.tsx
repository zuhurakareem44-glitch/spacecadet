'use client';

/**
 * Create-organization inline form (polish brief §3). Posts to
 * POST /organizations, which creates the organization party and grants the
 * caller an owner membership in one step; the returned party is appended
 * to the caller's list immediately so it can be selected without logging
 * out or refreshing.
 */
import { useState } from 'react';
import { api, type OrgParty } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';
import { IconBuilding, IconPlus } from './icons';

export function OrganizationForm({
  onCreated,
  openByDefault = false,
}: {
  onCreated: (party: OrgParty) => void;
  openByDefault?: boolean;
}) {
  const [open, setOpen] = useState(openByDefault);
  const [legalName, setLegalName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const token = getToken();
    if (!token) {
      toast('error', 'Please sign in first.');
      return;
    }
    if (legalName.trim().length < 2) {
      setError('Enter the business name as it should appear to buyers.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.createOrganization(token, {
        legalName: legalName.trim(),
        phone: phone.trim() || undefined,
      });
      onCreated({
        id: created.id,
        kind: 'organization',
        displayName: created.legalName,
        role: created.role,
      });
      toast('success', `“${created.legalName}” created. You are its owner.`);
      setLegalName('');
      setPhone('');
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the organization');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="sc-btn-ghost !min-h-11 text-sm"
      >
        <IconPlus size={16} aria-hidden="true" />
        Create an organization
      </button>
    );
  }

  return (
    // A div, not a form: this component is used inside the listing creation
    // form, and nested <form> elements are invalid HTML. Submission happens
    // via the button below (and Enter in the name field).
    <div className="sc-card sc-step-in space-y-4 bg-sc-brand-lime-50 p-5 !border-sc-brand-lime-100" role="group" aria-labelledby="org-form-title">
      <h3 id="org-form-title" className="flex items-center gap-2 font-display text-base font-bold text-sc-neutral-900">
        <span className="flex h-8 w-8 items-center justify-center border border-sc-neutral-200 bg-white text-sc-brand-forest" aria-hidden="true">
          <IconBuilding size={16} />
        </span>
        New organization
      </h3>
      <div>
        <label htmlFor="org-legal-name" className="sc-label">
          Business name
        </label>
        <input
          id="org-legal-name"
          className="sc-input"
          value={legalName}
          onChange={(e) => setLegalName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="e.g. Lakeview Stays Ltd"
          maxLength={200}
          required
          autoFocus
        />
        <p className="sc-hint">Shown on your listings. Legal registration details can be added later during verification.</p>
      </div>
      <div>
        <label htmlFor="org-phone" className="sc-label">
          Business phone <span className="font-normal text-sc-neutral-500">(optional)</span>
        </label>
        <input
          id="org-phone"
          className="sc-input"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+255 7XX XXX XXX"
          inputMode="tel"
          autoComplete="tel"
        />
      </div>
      {error ? (
        <p className="bg-sc-danger-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          className="sc-btn-primary flex-1 sm:flex-none"
          onClick={() => void submit()}
          disabled={busy}
        >
          {busy ? 'Creating…' : 'Create organization'}
        </button>
        <button type="button" className="sc-btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}
