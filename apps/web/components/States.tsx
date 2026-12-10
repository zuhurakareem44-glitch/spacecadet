/** Shared loading / empty / error states (Directive §15). */
import Link from 'next/link';

export function ListingSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sc-card overflow-hidden">
          <div className="sc-skeleton h-36 rounded-none" />
          <div className="space-y-3 p-4">
            <div className="sc-skeleton h-4 w-3/4" />
            <div className="sc-skeleton h-4 w-full" />
            <div className="sc-skeleton h-5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  actionLabel,
  actionHref,
}: {
  title: string;
  hint?: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="sc-card p-8 text-center" role="status">
      <p className="text-lg font-semibold text-[#0b2a4a]">{title}</p>
      {hint ? <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{hint}</p> : null}
      {actionLabel && actionHref ? (
        <Link href={actionHref} className="sc-btn-primary mt-4">
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function ErrorState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="sc-card border-red-200 bg-red-50 p-6" role="alert">
      <p className="font-semibold text-red-800">{title}</p>
      {hint ? <p className="mt-1 text-sm text-red-700">{hint}</p> : null}
    </div>
  );
}
