/**
 * Marketplace taxonomy (SPEC §4). Category names are data, not hardcoded
 * business logic scattered across clients (§4.1). Every offer declares its
 * transaction mode (§4.3); the seller's approved configuration — not the
 * category default alone — determines what is enabled.
 */

export type AssetType =
  | 'accommodation_unit'
  | 'property'
  | 'land_parcel'
  | 'vehicle'
  | 'equipment'
  | 'other';

export type TransactionMode =
  | 'managed_booking'
  | 'enquiry_only'
  | 'offer_and_deal'
  | 'external_transaction';

export interface CategoryDefinition {
  readonly slug: string;
  readonly assetTypes: readonly AssetType[];
  readonly defaultTransactionModes: readonly TransactionMode[];
  readonly allowsManagedBooking: boolean;
}

export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    slug: 'stays',
    assetTypes: ['accommodation_unit'],
    defaultTransactionModes: ['managed_booking', 'enquiry_only'],
    allowsManagedBooking: true,
  },
  {
    slug: 'residential-property',
    assetTypes: ['property'],
    defaultTransactionModes: ['enquiry_only', 'offer_and_deal'],
    allowsManagedBooking: false,
  },
  {
    slug: 'commercial-property',
    assetTypes: ['property'],
    defaultTransactionModes: ['enquiry_only', 'offer_and_deal'],
    allowsManagedBooking: false,
  },
  {
    slug: 'land',
    assetTypes: ['land_parcel'],
    defaultTransactionModes: ['enquiry_only', 'offer_and_deal'],
    allowsManagedBooking: false,
  },
  {
    slug: 'vehicles',
    assetTypes: ['vehicle'],
    defaultTransactionModes: ['managed_booking', 'offer_and_deal'],
    allowsManagedBooking: true,
  },
  {
    slug: 'equipment',
    assetTypes: ['equipment'],
    defaultTransactionModes: ['enquiry_only', 'managed_booking'],
    allowsManagedBooking: true,
  },
  {
    slug: 'other',
    assetTypes: ['other'],
    defaultTransactionModes: ['enquiry_only'],
    allowsManagedBooking: false,
  },
];

export function categoryBySlug(slug: string): CategoryDefinition | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

/**
 * Managed booking is only available when the category permits it AND the
 * specific offer declares it AND the listing is published (SPEC §4.2A, BKG-001).
 * API re-checks all three server-side; see apps/api booking service.
 */
export function offerAllowsManagedBooking(input: {
  categorySlug: string;
  transactionMode: TransactionMode;
  listingStatus: string;
}): boolean {
  if (input.listingStatus !== 'published') return false;
  if (input.transactionMode !== 'managed_booking') return false;
  const category = categoryBySlug(input.categorySlug);
  return category?.allowsManagedBooking ?? false;
}

// ---------------------------------------------------------------------------
// Verification outcomes (SPEC §6.9 TRU-003). Precise names only — a generic
// "legally verified" badge is prohibited (TRU-004).
// ---------------------------------------------------------------------------

export const VERIFICATION_OUTCOMES = [
  'identity_checked',
  'organization_checked',
  'seller_authority_reviewed',
  'location_visited',
  'document_reviewed',
  'inspection_completed',
] as const;

export type VerificationOutcome = (typeof VERIFICATION_OUTCOMES)[number];

export const VERIFICATION_SUBJECTS = [
  'identity',
  'organization',
  'seller_authority',
  'asset_evidence',
  'physical_inspection',
] as const;

export type VerificationSubject = (typeof VERIFICATION_SUBJECTS)[number];

export const PROHIBITED_BADGE_CLAIMS = ['legally_verified', 'title_guaranteed', 'government_approved'] as const;
