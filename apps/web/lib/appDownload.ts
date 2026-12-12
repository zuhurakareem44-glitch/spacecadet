/**
 * Android app download configuration — single source of truth for every
 * "Get the app" surface (homepage hero band, /download page, footer,
 * header drawer). The APK itself is built by GitHub Actions
 * (.github/workflows/release-apk.yml) on version tags and attached to
 * the GitHub Release; this URL must be bumped in lockstep with the tag.
 */
export const APP_VERSION = '0.1.7';

/** Direct APK asset on the tagged GitHub Release (27 MB, arm64-v8a). */
export const APK_DOWNLOAD_URL =
  `https://github.com/zuhurakareem44-glitch/spacecadet/releases/download/v${APP_VERSION}/spacecadet-v${APP_VERSION}-arm64.apk`;

/** Human-facing release page (notes, previous versions). */
export const RELEASES_URL =
  'https://github.com/zuhurakareem44-glitch/spacecadet/releases';
