import { ListingDetailSkeleton } from '../../../components/States';

/** Listing detail fallback while the asset, offers and media load. */
export default function ListingDetailLoading() {
  return <ListingDetailSkeleton />;
}
