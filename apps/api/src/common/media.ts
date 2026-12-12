/**
 * Public media URL resolver (single source of truth for every cover/poster
 * the API hands out).
 *
 * Catalogue photos are served by the WEB deployment from
 * `apps/web/public/catalogue/...` (they are not on the API origin — verified
 * live: web 200, API 404). Uploaded media lives in object storage and is
 * addressed by its object key. Clients (web SSR and the Android app) must
 * never guess an origin from the API base: the API emits ONE absolute,
 * loadable URL per media row and per listing cover, resolved here.
 *
 * Resolution order for a stored key:
 *  1. already absolute http(s)  → returned trimmed, unchanged
 *  2. `/catalogue/...`          → WEB_PUBLIC_BASE_URL origin (static files
 *                                served by the web app / CDN)
 *  3. any other key/path       → PUBLIC_MEDIA_BASE_URL origin (object storage)
 *                                when configured, else the web origin
 * Trailing whitespace is trimmed (a stray space in a dashboard env value
 * once took the marketplace down — see commit 3205685) and leading slashes
 * are normalised so `key`, `/key` and `//key` all resolve identically.
 */

function cleanOrigin(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  return trimmed === '' ? null : trimmed;
}

function webOrigin(): string {
  return (
    cleanOrigin(process.env['WEB_PUBLIC_BASE_URL']) ??
    cleanOrigin(process.env['NEXT_PUBLIC_WEB_BASE_URL']) ??
    'https://spacecadet-reg-a939.vercel.app'
  );
}

function mediaOrigin(): string | null {
  return cleanOrigin(process.env['PUBLIC_MEDIA_BASE_URL']);
}

/** Resolve a stored object key / web-relative path to an absolute loadable URL. */
export function resolveMediaUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const path = `/${trimmed.replace(/^\/+/, '')}`;
  if (path.startsWith('/catalogue/')) return `${webOrigin()}${path}`;
  const origin = mediaOrigin() ?? webOrigin();
  return `${origin}${path}`;
}

export interface MediaLike {
  objectKey?: string | null;
  moderationState?: string | null;
  isCover?: boolean | null;
  sortOrder?: number | null;
}

/**
 * Pick the poster for a listing from its media rows: approved only,
 * `isCover` first, then lowest sort order. Returns the ABSOLUTE URL (via
 * resolveMediaUrl) or null when the listing has no approved photo — clients
 * render their designed category fallback in that case, never a 404.
 */
export function pickCoverUrl(media: readonly MediaLike[] | null | undefined): string | null {
  if (!media || media.length === 0) return null;
  const approved = media.filter((m) => m.moderationState === 'approved' && !!m.objectKey);
  if (approved.length === 0) return null;
  const sorted = [...approved].sort((a, b) => {
    const aCover = a.isCover ? 0 : 1;
    const bCover = b.isCover ? 0 : 1;
    if (aCover !== bCover) return aCover - bCover;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });
  return resolveMediaUrl(sorted[0]?.objectKey);
}
