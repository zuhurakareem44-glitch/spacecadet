/**
 * Typed API client (SPEC §8.6: OpenAPI-generated clients for web/mobile).
 * Server components call with the internal base URL; browser calls go through
 * the same shapes. Tokens live in memory/sessionStorage for the dev adapter —
 * production web auth uses HTTP-only cookies via the BFF (ADR-002, §8.4).
 */
import type { CurrencyCode } from '@spacecadet/domain';

// Trim defensively: env vars pasted into Vercel/Render dashboards routinely
// pick up a trailing space, which turned every fetch into
// ".../api/v1%20/listings" → 400 and took the live marketplace down.
const rawBaseUrl =
  process.env['NEXT_PUBLIC_API_BASE_URL'] ??
  process.env['API_BASE_URL'] ??
  'http://localhost:4000/api/v1';
const BASE_URL = rawBaseUrl.trim().replace(/\/+$/, '');

export interface ApiOffer {
  id: string;
  transactionMode: 'managed_booking' | 'enquiry_only' | 'offer_and_deal' | 'external_transaction';
  amountMinor: string;
  currency: CurrencyCode;
  priceUnit: string;
  negotiationEnabled: boolean;
}

export interface ListingSummary {
  id: string;
  slug: string | null;
  title: string;
  description: string;
  categorySlug: string;
  status: string;
  countryCode: string;
  locale: string;
  publishedAt: string | null;
  offers: ApiOffer[];
  assetId: string;
  /**
   * Absolute, loadable poster URL emitted by the API on every listing
   * payload (search, detail, related, saved). Null = no approved photo;
   * render the designed category fallback, never guess an origin.
   */
  coverObjectKey?: string | null;
}

export interface ListingDetail extends Omit<ListingSummary, 'offers'> {
  offers: Array<ApiOffer & { feesMinor?: string | null; depositMinor?: string | null }>;
  media: Array<{ id: string; objectKey: string; url?: string | null; mediaType: string; moderationState: string }>;
  asset: Record<string, unknown> | null;
  /** Public represented-party summary (display name, kind, country) or null. */
  seller?: { id: string; kind: string; displayName: string; countryCode: string } | null;
}

export interface OrganizationSummary {
  id: string;
  legalName?: string;
  kind: 'individual' | 'organization';
  displayName: string;
  role: string;
}

export interface OrgParty {
  id: string;
  kind: 'individual' | 'organization';
  displayName: string;
  role: string;
}

export interface BookingSummary {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  currency: string;
  offerId: string;
}

/** One row in GET /conversations (backend messaging contract). */
export interface ConversationSummary {
  id: string;
  enquiryId: string | null;
  offerId: string | null;
  listingId: string | null;
  listingTitle: string | null;
  listingSlug: string | null;
  categorySlug: string | null;
  counterparty: {
    userId: string | null;
    displayName: string;
    partyId: string | null;
  };
  lastMessage: {
    id: string;
    body: string;
    senderUserId: string;
    createdAt: string;
    deleted: boolean;
  } | null;
  unreadCount: number;
  muted: boolean;
  otherTyping: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadMessage {
  id: string;
  conversationId: string;
  senderUserId: string;
  senderDisplayName: string;
  body: string;
  deleted: boolean;
  clientMessageId: string | null;
  readAt: string | null;
  mine: boolean;
  createdAt: string;
}

export interface ThreadDetail {
  id: string;
  enquiryId: string | null;
  createdAt: string;
  listing: { id: string; title: string | null; slug: string | null; categorySlug: string } | null;
  participants: Array<{ userId: string | null; displayName: string; partyId: string | null; role: string }>;
  messages: ThreadMessage[];
  otherTyping: boolean;
  blockedByMe: boolean;
  iAmBlocked: boolean;
  muted: boolean;
}

export interface ConversationSearchResult {
  conversationId: string;
  listingTitle: string | null;
  message: { id: string; body: string; senderUserId: string; createdAt: string };
}

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { token?: string; revalidate?: number } = {},
): Promise<T> {
  const { token, headers, revalidate, ...rest } = init;
  const isPublicRead =
    !token &&
    (!rest.method || rest.method.toUpperCase() === 'GET') &&
    revalidate === undefined;
  const res = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
    // Public reads use Next's data cache (30s) so SSR pages and repeat
    // visits don't re-hit the API; authed/private reads never cache.
    cache: token ? 'no-store' : isPublicRead ? 'force-cache' : 'no-store',
    ...(isPublicRead ? { next: { revalidate: 30 } } : {}),
    ...(revalidate !== undefined ? { next: { revalidate } } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (body['error'] ?? {}) as { code?: string; message?: string };
    throw new ApiClientError(res.status, err.code ?? 'HTTP_ERROR', err.message ?? res.statusText);
  }
  return body as T;
}

export interface SearchParams {
  q?: string;
  category?: string;
  transactionMode?: string;
  priceUnit?: string;
  minPriceMinor?: string;
  maxPriceMinor?: string;
  countryCode?: string;
  localitySlug?: string;
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'oldest';
  bedrooms?: number;
  bathrooms?: number;
  furnished?: string;
  guests?: number;
  minAreaSqm?: number;
  maxAreaSqm?: number;
  vehicleMake?: string;
  vehicleYearMin?: number;
  transmission?: string;
  condition?: string;
  limit?: number;
  offset?: number;
}

export const api = {
  baseUrl: BASE_URL,
  searchListings(params: SearchParams): Promise<{ items: ListingSummary[]; meta: { total: number; limit: number; offset: number; hasMore: boolean } }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return request(`/listings?${qs.toString()}`);
  },
  suggestions(q: string): Promise<{ listings: Array<{ id: string; slug: string | null; title: string }>; localities: Array<{ slug: string; name: string }> }> {
    return request(`/search/suggestions?q=${encodeURIComponent(q)}`);
  },
  offerAvailability(offerId: string): Promise<{ managed: boolean; bookedRanges: Array<{ startsAt: string; endsAt: string; status: string }>; note?: string }> {
    return request(`/offers/${offerId}/availability`);
  },
  getRelated(listingId: string): Promise<ListingDetail[]> {
    return request(`/listings/${listingId}/related`);
  },
  saveListing(token: string, listingId: string) {
    return request(`/listings/${listingId}/save`, { method: 'POST', token });
  },
  unsaveListing(token: string, listingId: string) {
    return request(`/listings/${listingId}/save`, { method: 'DELETE', token });
  },
  recordView(token: string, listingId: string) {
    return request(`/listings/${listingId}/view`, { method: 'POST', token });
  },
  reportListing(token: string, listingId: string, reason: string, details?: string) {
    return request<{ id: string; status: string }>(`/listings/${listingId}/report`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason, details }),
    });
  },
  mySaved(token: string): Promise<ListingSummary[]> {
    return request('/listings/mine/saved', { token });
  },
  myRecent(token: string): Promise<ListingSummary[]> {
    return request('/listings/mine/recently-viewed', { token });
  },
  myListings(token: string): Promise<ListingSummary[]> {
    return request('/listings/mine/listings', { token });
  },
  sellerStats(token: string): Promise<{ totalListings: number; listingsByStatus: Record<string, number>; activeBookings: number; completedBookings: number; openEnquiries: number }> {
    return request('/listings/mine/stats', { token });
  },
  createMediaIntent(token: string, listingId: string, contentType: string, sizeBytes: number) {
    return request<{ mediaId: string; objectKey: string; expiresInSeconds: number }>(`/listings/${listingId}/media-intents`, {
      method: 'POST',
      token,
      body: JSON.stringify({ contentType, sizeBytes }),
    });
  },
  completeMedia(token: string, mediaId: string) {
    return request(`/listings/media/${mediaId}/complete`, { method: 'POST', token, body: JSON.stringify({}) });
  },
  createListing(token: string, body: Record<string, unknown>) {
    return request<ListingDetail>('/listings', { method: 'POST', token, body: JSON.stringify(body) });
  },
  addOffer(token: string, listingId: string, body: Record<string, unknown>) {
    return request(`/listings/${listingId}/offers`, { method: 'POST', token, body: JSON.stringify(body) });
  },
  listingAction(token: string, listingId: string, action: 'submit' | 'publish' | 'pause') {
    return request<ListingDetail>(`/listings/${listingId}/${action}`, { method: 'POST', token });
  },
  getListing(idOrSlug: string): Promise<ListingDetail> {
    return request(`/listings/${encodeURIComponent(idOrSlug)}`);
  },
  mapListings(params: SearchParams = {}): Promise<{
    markers: Array<{
      listingId: string;
      title: string;
      latitude: number | null;
      longitude: number | null;
      precision: string;
      offers: ApiOffer[];
    }>;
  }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    const suffix = qs.toString();
    return request(`/map/listings${suffix ? `?${suffix}` : ''}`);
  },
  login(email: string, password: string): Promise<{ accessToken: string; user: { id: string; email: string; displayName: string } }> {
    return request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  },
  register(input: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    countryCode?: string;
    accountKind?: 'customer' | 'seller';
    businessName?: string;
  }): Promise<{
    accessToken: string;
    user: { id: string; email: string; displayName: string; accountKind?: string; sellerStatus?: string; emailVerified?: boolean };
    verificationToken?: string;
    emailVerified: boolean;
  }> {
    return request('/auth/register', { method: 'POST', body: JSON.stringify(input) });
  },
  verifyEmail(token: string): Promise<{ ok: true; email: string; emailVerified: boolean }> {
    return request('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
  },
  resendVerification(email: string): Promise<{ ok: true; verificationToken?: string }> {
    return request('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) });
  },
  googleLogin(idToken: string): Promise<{
    accessToken: string;
    user: { id: string; email: string; displayName: string };
    isNewUser: boolean;
    emailVerified: boolean;
  }> {
    return request('/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) });
  },
  sellerApplications(token: string): Promise<
    Array<{ userId: string; email: string; displayName: string; businessName: string | null; status: string; appliedAt: string }>
  > {
    return request('/auth/seller-applications', { token });
  },
  sellerApplicationDecision(token: string, userId: string, decision: 'approved' | 'rejected') {
    return request(`/auth/seller-applications/${userId}/decision`, {
      method: 'POST',
      token,
      body: JSON.stringify({ decision }),
    });
  },
  me(token: string): Promise<{ id: string; email: string; displayName: string; memberships: unknown[]; staffRoles: string[] }> {
    return request('/auth/me', { token });
  },
  /** All parties the signed-in user actively represents (personal + orgs). */
  myOrganizations(token: string): Promise<OrgParty[]> {
    return request('/organizations', { token });
  },
  personalParty(token: string): Promise<OrgParty | null> {
    return request('/organizations/me/personal', { token });
  },
  createOrganization(token: string, body: { legalName: string; countryCode?: string; phone?: string }) {
    return request<{ id: string; legalName: string; countryCode: string; role: string }>('/organizations', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    });
  },
  createAsset(token: string, partyId: string, body: Record<string, unknown>) {
    return request<Record<string, unknown>>(`/organizations/${partyId}/assets`, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    });
  },
  createEnquiry(token: string, offerId: string, message?: string) {
    return request<{ id: string; offerId: string; status: string; conversationId?: string | null }>(
      `/offers/${offerId}/enquiries`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ message }),
      },
    );
  },
  placeHold(token: string, offerId: string, body: { startsAt: string; endsAt: string }, idempotencyKey: string) {
    return request<{ id: string; status: string; totalMinor: string; currency: string; holdExpiresAt: string | null }>(
      `/offers/${offerId}/booking-holds`,
      {
        method: 'POST',
        token,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(body),
      },
    );
  },
  createPaymentIntent(token: string, bookingId: string, idempotencyKey: string) {
    return request<{ id: string; status: string; amountMinor: string; currency: string }>(
      '/payment-intents',
      {
        method: 'POST',
        token,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ bookingId }),
      },
    );
  },
  myBookings(token: string): Promise<BookingSummary[]> {
    return request('/me/bookings', { token });
  },
  /** Bookings on listings my organizations represent (seller side). */
  sellerBookings(token: string): Promise<BookingSummary[]> {
    return request('/seller/bookings', { token });
  },
  /** Cancel a booking you own (server derives customer vs seller from
   * ownership; a seller-party member cancels as the seller). */
  cancelBooking(token: string, bookingId: string) {
    return request<{ id: string; status: string }>(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },
  myEnquiries(token: string) {
    return request<Record<string, unknown>[]>('/me/enquiries', { token });
  },
  myDeals(token: string) {
    return request<Record<string, unknown>[]>('/me/deals', { token });
  },
  opsListings(token: string, status?: string) {
    return request<Record<string, unknown>[]>(`/ops/listings${status ? `?status=${status}` : ''}`, { token });
  },
  opsReports(token: string): Promise<Array<{ id: string; listingId: string; reason: string; details: string | null; status: string; createdAt: string }>> {
    return request('/ops/reports', { token });
  },
  reportAction(token: string, reportId: string, action: 'dismiss' | 'hide_listing' | 'reviewing') {
    return request<{ id: string; status: string }>(`/ops/reports/${reportId}/action`, {
      method: 'POST',
      token,
      body: JSON.stringify({ action }),
    });
  },
  opsVerification(token: string) {
    return request<Record<string, unknown>[]>('/ops/verification-cases', { token });
  },
  opsPayments(token: string) {
    return request<Array<{ id: string; amountMinor: string; currency: string; status: string }>>('/ops/payments', { token });
  },
  opsJournal(token: string) {
    return request<Array<{ id: string; memo: string; lines: Array<{ side: string; amountMinor: string; currency: string }> }>>('/ops/journal', { token });
  },
  opsAudit(token: string) {
    return request<{ items: Record<string, unknown>[] }>('/ops/audit-logs?limit=30', { token });
  },
  moderationHold(token: string, listingId: string, reasonCode: string) {
    return request(`/listings/${listingId}/moderation-hold`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reasonCode }),
    });
  },
  /** Admin approval queue: submitted listings awaiting a decision. */
  opsListingReviews(token: string): Promise<Array<{ id: string; slug: string | null; title: string; categorySlug: string; status: string; countryCode: string; createdAt: string | null; submittedAt: string | null }>> {
    return request('/ops/listing-reviews', { token });
  },
  /** Publish a submitted listing after admin review (staff-gated). */
  opsPublishListing(token: string, listingId: string) {
    return request<{ id: string; status: string }>(`/ops/listings/${encodeURIComponent(listingId)}/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },
  /** Reject a submitted listing back to draft with a reason (staff-gated). */
  opsRejectListing(token: string, listingId: string, reasonCode: string) {
    return request<{ id: string; status: string }>(`/ops/listings/${encodeURIComponent(listingId)}/reject`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reasonCode }),
    });
  },
  // ── Account & settings (Batch 2/3) ───────────────────────────────────
  mySettings(token: string): Promise<{
    accountType: string;
    categories: string[];
    settings: {
      displayName: string;
      preferredLocale: 'en' | 'sw';
      countryCode: string | null;
      phoneE164: string | null;
      notifications: {
        emailEnquiries: boolean;
        emailBookingUpdates: boolean;
        emailDealUpdates: boolean;
        emailMarketing: boolean;
        smsAlerts: boolean;
        pushEnabled: boolean;
      };
      privacy: { showVerifiedBadges: boolean; shareSavedSignals: boolean; publicOrgDirectory: boolean };
      listings: {
        defaultLocationPrecision: 'exact' | 'approximate' | 'hidden';
        defaultTransactionMode: string;
        autoPublishAfterReview: boolean;
      };
    };
  }> {
    return request('/me/settings', { token });
  },
  updateSettings(
    token: string,
    patch: {
      displayName?: string;
      preferredLocale?: 'en' | 'sw';
      countryCode?: string;
      phone?: string;
      notifications?: Record<string, boolean>;
      privacy?: Record<string, boolean>;
      listings?: Record<string, unknown>;
    },
  ) {
    return request('/me/settings', { method: 'PATCH', token, body: JSON.stringify(patch) });
  },
  changePassword(token: string, currentPassword: string, newPassword: string) {
    return request<{ ok: true }>('/me/password', {
      method: 'POST',
      token,
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
  mySessions(token: string): Promise<Array<{ tokenId: string; issuedAt: string; expiresAt: string; current: boolean }>> {
    return request('/me/sessions', { token });
  },
  revokeSession(token: string, tokenId: string) {
    return request<{ ok: true }>(`/me/sessions/${encodeURIComponent(tokenId)}`, { method: 'DELETE', token });
  },
  revokeAllSessions(token: string) {
    return request<{ ok: true }>('/me/sessions/revoke-all', { method: 'POST', token, body: JSON.stringify({}) });
  },
  logout(token: string) {
    return request<{ ok: true }>('/auth/logout', { method: 'POST', token, body: JSON.stringify({}) });
  },
  organizationSettings(token: string, organizationId: string) {
    return request<{
      organizationId: string;
      enquiryAutoAssign: boolean;
      requirePublishApproval: boolean;
      businessProfile: Record<string, unknown>;
    }>(`/me/organizations/${organizationId}/settings`, { token });
  },
  updateOrganizationSettings(
    token: string,
    organizationId: string,
    patch: { enquiryAutoAssign?: boolean; requirePublishApproval?: boolean; businessProfile?: Record<string, unknown> },
  ) {
    return request(`/me/organizations/${organizationId}/settings`, {
      method: 'PATCH',
      token,
      body: JSON.stringify(patch),
    });
  },
  platformSettings(token: string): Promise<{ maintenanceMode: boolean; featuredCategories: string[]; announcement: string | null }> {
    return request('/me/platform-settings', { token });
  },
  updatePlatformSettings(
    token: string,
    patch: { maintenanceMode?: boolean; featuredCategories?: string[]; announcement?: string | null },
  ) {
    return request('/me/platform-settings', { method: 'PATCH', token, body: JSON.stringify(patch) });
  },
  deleteAccount(token: string, password: string, confirmEmail: string) {
    return request<{ ok: true; deletedAt: string }>('/me', {
      method: 'DELETE',
      token,
      body: JSON.stringify({ password, confirmEmail }),
    });
  },
  // ── Messaging (worker C contract) ─────────────────────────────────────
  // All authed calls pass `token`, so request() applies no-store automatically.
  conversations(token: string): Promise<ConversationSummary[]> {
    return request('/conversations', { token });
  },
  conversationUnreadCount(token: string): Promise<{ count: number }> {
    return request('/conversations/unread-count', { token });
  },
  conversationSearch(token: string, q: string): Promise<ConversationSearchResult[]> {
    return request(`/search/conversations?q=${encodeURIComponent(q)}`, { token });
  },
  getConversation(token: string, id: string): Promise<ThreadDetail> {
    return request(`/conversations/${encodeURIComponent(id)}`, { token });
  },
  pollMessages(token: string, id: string, sinceISO: string): Promise<ThreadMessage[]> {
    return request(`/conversations/${encodeURIComponent(id)}/messages?since=${encodeURIComponent(sinceISO)}`, { token });
  },
  sendMessage(
    token: string,
    id: string,
    body: string,
    clientMessageId?: string,
  ): Promise<ThreadMessage> {
    return request(`/conversations/${encodeURIComponent(id)}/messages`, {
      method: 'POST',
      token,
      body: JSON.stringify(clientMessageId !== undefined ? { body, clientMessageId } : { body }),
    });
  },
  markConversationRead(
    token: string,
    id: string,
    upToMessageId?: string,
  ): Promise<{ ok: boolean; unreadCount: number }> {
    return request(`/conversations/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      token,
      body: JSON.stringify(upToMessageId !== undefined ? { upToMessageId } : {}),
    });
  },
  pingTyping(token: string, id: string): Promise<{ ok: boolean }> {
    return request(`/conversations/${encodeURIComponent(id)}/typing`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },
  reportMessage(token: string, id: string, reason: string): Promise<{ id: string; status: 'open' }> {
    return request(`/messages/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason }),
    });
  },
  deleteMessage(token: string, id: string): Promise<{ ok: boolean }> {
    return request(`/messages/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },
  blockConversation(token: string, id: string): Promise<{ blocked: boolean }> {
    return request(`/conversations/${encodeURIComponent(id)}/block`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },
  unblockConversation(token: string, id: string): Promise<{ blocked: boolean }> {
    return request(`/conversations/${encodeURIComponent(id)}/unblock`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },
  muteConversation(token: string, id: string, muted: boolean): Promise<{ muted: boolean }> {
    return request(`/conversations/${encodeURIComponent(id)}/mute`, {
      method: 'POST',
      token,
      body: JSON.stringify({ muted }),
    });
  },
};

/** Format minor units for display (never floats — delegates to domain rules). */
export function formatPrice(amountMinor: string, currency: CurrencyCode, priceUnit: string): string {
  const exponent = currency === 'UGX' || currency === 'RWF' ? 0 : 2;
  const value = BigInt(amountMinor);
  const whole = exponent === 0 ? value.toString() : (value / 100n).toString();
  const fraction = exponent === 0 ? '' : `.${(value % 100n).toString().padStart(2, '0')}`;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const unit =
    priceUnit === 'per_night' ? ' /night'
    : priceUnit === 'per_day' ? ' /day'
    : priceUnit === 'per_month' ? ' /month'
    : priceUnit === 'per_week' ? ' /week'
    : priceUnit === 'per_hour' ? ' /hour'
    : priceUnit === 'per_acre' ? ' /acre'
    : priceUnit === 'per_sqm' ? ' /sqm'
    : '';
  return `${currency} ${grouped}${fraction}${unit}`;
}

export const CATEGORY_LABELS: Record<string, string> = {
  stays: 'Stays',
  'residential-property': 'Residential property',
  'commercial-property': 'Commercial property',
  land: 'Land',
  vehicles: 'Vehicles',
  equipment: 'Equipment',
  other: 'Other assets',
};

export const TRANSACTION_MODE_LABELS: Record<string, string> = {
  managed_booking: 'Book online',
  enquiry_only: 'Enquiry only',
  offer_and_deal: 'Make an offer',
  external_transaction: 'Off-platform deal',
};
