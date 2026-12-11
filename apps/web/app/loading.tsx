import { ListingSkeletonGrid } from '../components/States';

/** Instant navigation fallback while the homepage streams in. */
export default function HomeLoading() {
  return (
    <div className="space-y-14 lg:space-y-20" role="status" aria-label="Loading">
      <section className="-mx-4 border-b border-sc-neutral-200 px-4 pb-14 pt-10 sm:-mx-6 sm:px-6 sm:pt-16 lg:-mx-10 lg:px-10 lg:pb-20" aria-hidden="true">
        <div className="sc-skeleton h-7 w-44 rounded-none" />
        <div className="sc-skeleton mt-6 h-20 w-3/4 max-w-xl rounded-none" />
        <div className="sc-skeleton mt-4 h-5 w-2/3 max-w-md rounded-none" />
        <div className="sc-skeleton mt-8 h-16 w-full max-w-xl rounded-none" />
      </section>
      <section aria-hidden="true">
        <div className="sc-skeleton h-8 w-56 rounded-none" />
        <div className="mt-6">
          <ListingSkeletonGrid count={8} />
        </div>
      </section>
    </div>
  );
}
