'use client';

/** Save/unsave toggle (Directive §3.3). Optimistic UI with rollback on error. */
import { useState } from 'react';
import { api } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';

export function SaveButton({
  listingId,
  initialSaved = false,
  labels,
}: {
  listingId: string;
  initialSaved?: boolean;
  labels: { save: string; saved: string; signInFirst: string };
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const token = getToken();
    if (!token) {
      toast('error', labels.signInFirst);
      return;
    }
    const next = !saved;
    setSaved(next); // optimistic
    setBusy(true);
    try {
      if (next) {
        await api.saveListing(token, listingId);
        toast('success', labels.saved);
      } else {
        await api.unsaveListing(token, listingId);
      }
    } catch (err) {
      setSaved(!next);
      toast('error', err instanceof Error ? err.message : 'Could not update saved listings');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? labels.saved : labels.save}
      className={`sc-badge min-h-9 border px-3 py-1.5 text-sm ${
        saved
          ? 'border-[#0e7c7b] bg-[#0e7c7b] text-white'
          : 'border-slate-300 bg-white text-[#0b2a4a] hover:border-[#0e7c7b]'
      }`}
    >
      {saved ? '♥ ' : '♡ '}
      {saved ? labels.saved : labels.save}
    </button>
  );
}
