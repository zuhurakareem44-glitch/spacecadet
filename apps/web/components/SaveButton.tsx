'use client';

/**
 * Favourite/save toggle: squared white control over the card image,
 * optimistic UI with rollback on error. On detail pages it sits next to
 * other actions as a labelled control. Saved state reads emerald + label.
 */
import { useState } from 'react';
import { api } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';
import { IconHeart, IconHeartFilled } from './icons';

export function SaveButton({
  listingId,
  initialSaved = false,
  labels,
  variant = 'circle',
  onToggle,
}: {
  listingId: string;
  initialSaved?: boolean;
  labels: { save: string; saved: string; signInFirst: string };
  variant?: 'circle' | 'pill';
  /** Notified after a successful toggle (e.g. remove from a saved grid). */
  onToggle?: (saved: boolean) => void;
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
      onToggle?.(next);
    } catch (err) {
      setSaved(!next);
      toast('error', err instanceof Error ? err.message : 'Could not update saved listings');
    } finally {
      setBusy(false);
    }
  }

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={saved}
        aria-label={saved ? labels.saved : labels.save}
        className={`sc-chip min-h-11 ${saved ? 'sc-chip-active' : ''}`}
      >
        {saved ? <IconHeartFilled size={17} className="text-sc-brand-emerald" /> : <IconHeart size={17} />}
        {saved ? labels.saved : labels.save}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? labels.saved : labels.save}
      className="sc-icon-btn bg-white"
    >
      {saved ? (
        <IconHeartFilled size={19} className="text-sc-brand-emerald" />
      ) : (
        <IconHeart size={19} className="text-sc-neutral-800" />
      )}
    </button>
  );
}
