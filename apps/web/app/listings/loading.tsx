import { ListingSkeletonGrid } from '../../components/States';

/** Search results fallback on navigation and filter changes. */
export default function ListingsLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading results">
      <div aria-hidden="true">
        <div className="sc-skeleton h-10 w-72 rounded-none" />
        <div className="sc-skeleton mt-3 h-5 w-48 rounded-none" />
        <div className="mt-6 flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="sc-skeleton h-10 w-24 rounded-[4px]" />
          ))}
        </div>
      </div>
      <ListingSkeletonGrid count={12} />
    </div>
  );
}
