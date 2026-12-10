'use client';

/** Minimal toast system (Directive §15): success/error feedback without
 *  blocking dialogs. Render <Toaster/> once in a client page; call toast(). */
import { useEffect, useState } from 'react';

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
      className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4"
      aria-live="polite"
      aria-label="Notifications"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`sc-toast pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
            t.kind === 'success'
              ? 'bg-emerald-700 text-white'
              : t.kind === 'error'
                ? 'bg-red-700 text-white'
                : 'bg-[#0b2a4a] text-white'
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
