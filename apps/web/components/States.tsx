/** Shared loading / empty / error states. Skeleton shapes mirror the
 *  real cards they stand in for (sharp 2px frame, 4/3 media, title lines)
 *  so content arrival doesn't shift layout. */
import Link from 'next/link';
import { IconAlert, IconCompass } from './icons';

export function ListingSkeletonCard() {
  return (
    <div aria-hidden="true">
      <div className="border border-sc-neutral-200 bg-white shadow-sc-xs" style={{ borderRadius: 2 }}>
        <div className="sc-skeleton aspect-[4/3]" />
      </div>
      <div className="space-y-2.5 px-1 pt-3">
        <div className="sc-skeleton h-4 w-3/4 rounded-none" />
        <div className="sc-skeleton h-3.5 w-full rounded-none" />
        <div className="sc-skeleton h-3.5 w-2/3 rounded-none" />
        <div className="sc-skeleton h-5 w-1/2 rounded-none" />
      </div>
    </div>
  );
}

export function ListingSkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Loading listings">
      {Array.from({ length: count }).map((_, i) => (
        <ListingSkeletonCard key={i} />
      ))}
    </div>
  );
}

export function ListingDetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading listing">
      <div className="sc-skeleton h-4 w-64 rounded-none" aria-hidden="true" />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5" aria-hidden="true">
          <div className="sc-skeleton h-10 w-3/4 rounded-none" />
          <div className="border border-sc-neutral-200 bg-white shadow-sc-xs" style={{ borderRadius: 2 }}>
            <div className="sc-skeleton aspect-[4/3]" />
          </div>
          <div className="space-y-2.5">
            <div className="sc-skeleton h-4 w-full rounded-none" />
            <div className="sc-skeleton h-4 w-5/6 rounded-none" />
            <div className="sc-skeleton h-4 w-2/3 rounded-none" />
          </div>
          <div className="space-y-2.5">
            <div className="sc-skeleton h-3.5 w-full rounded-none" />
            <div className="sc-skeleton h-3.5 w-4/5 rounded-none" />
            <div className="sc-skeleton h-3.5 w-3/5 rounded-none" />
          </div>
        </div>
        <div className="space-y-4" aria-hidden="true">
          <div className="sc-skeleton h-56 w-full rounded-none" />
          <div className="sc-skeleton h-12 w-full rounded-none" />
        </div>
      </div>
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
    <div className="sc-card px-6 py-12 text-center" role="status">
      <span className="mx-auto flex h-12 w-12 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest" aria-hidden="true">
        <IconCompass size={22} />
      </span>
      <p className="mt-4 text-lg font-semibold text-sc-neutral-900">{title}</p>
      {hint ? <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-sc-neutral-600">{hint}</p> : null}
      {actionLabel && actionHref ? (
        <Link href={actionHref} className="sc-btn-primary mt-5">
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function ErrorState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="border border-sc-danger/30 bg-sc-danger-soft px-5 py-4" role="alert">
      <p className="flex items-center gap-2 font-semibold text-sc-danger">
        <IconAlert size={18} aria-hidden="true" />
        {title}
      </p>
      {hint ? <p className="mt-1 pl-7 text-sm leading-relaxed text-sc-danger/90">{hint}</p> : null}
    </div>
  );
}
