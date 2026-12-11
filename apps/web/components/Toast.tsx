'use client';

/** Minimal toast system (designprofile §15): success/error feedback
 *  without blocking dialogs. Render <Toaster/> once in a client page;
 *  call toast(). */
import { useEffect, useState } from 'react';
import { IconAlert, IconCheck } from './icons';

export interface ToastItem {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

type Listener = (t: Omit<ToastItem, 'id'>) => void;
const listeners = new Set<Listener>();

export function toast(kind: ToastItem['kind'], message: string): void {
  for (const fn of listeners) fn({ kind, message });
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const fn: Listener = (t) => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { ...t, id }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((i) => i.id !== id));
      }, 4600);
    };
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed bottom-20 left-1/2 z-[80] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4 md:bottom-6"
      aria-live="polite"
      aria-label="Notifications"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`sc-toast pointer-events-auto flex items-start gap-2.5 rounded-sc-lg px-4 py-3 text-sm font-medium leading-relaxed shadow-sc-overlay ${
            t.kind === 'success'
              ? 'bg-sc-success text-white'
              : t.kind === 'error'
                ? 'bg-sc-danger text-white'
                : 'bg-sc-neutral-900 text-white'
          }`}
        >
          {t.kind === 'success' ? (
            <IconCheck size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : t.kind === 'error' ? (
            <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
