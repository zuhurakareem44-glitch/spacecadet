/**
 * Download-link lockstep (reported: "MAKE SURE THE APK IS IN THE SITE
 * DOWNLOADABLE").
 *
 * The site's "Download the Android app" CTA must always point at the
 * tagged GitHub Release asset for the CURRENT app version. A mismatch
 * (page advertising v0.1.3 while CI published v0.1.4, or vice versa)
 * silently 404s — exactly the class of bug behind the poster 404s.
 * These tests pin the contract: URL shape, version consistency between
 * the download URL and the displayed version, and that the version is a
 * sane semver the release workflow (v* tags) can produce.
 */
import { describe, expect, it } from 'vitest';
import { APP_VERSION, APK_DOWNLOAD_URL, RELEASES_URL } from './appDownload';

describe('appDownload lockstep', () => {
  it('download URL embeds the displayed APP_VERSION (no drift)', () => {
    expect(APK_DOWNLOAD_URL).toContain(`v${APP_VERSION}`);
    expect(APK_DOWNLOAD_URL).toContain(`spacecadet-v${APP_VERSION}-arm64.apk`);
  });

  it('points at the spacecadet GitHub releases download path', () => {
    expect(APK_DOWNLOAD_URL).toMatch(
      /^https:\/\/github\.com\/[^/]+\/spacecadet\/releases\/download\/v[^/]+\/spacecadet-v[^/]+-arm64\.apk$/,
    );
    expect(RELEASES_URL).toBe('https://github.com/zuhurakareem44-glitch/spacecadet/releases');
  });

  it('APP_VERSION is a semver the v* tag workflow can publish', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('never falls back to a placeholder or localhost URL', () => {
    expect(APK_DOWNLOAD_URL).not.toContain('localhost');
    expect(APK_DOWNLOAD_URL).not.toContain('#');
    expect(APK_DOWNLOAD_URL).not.toContain('example');
  });
});
