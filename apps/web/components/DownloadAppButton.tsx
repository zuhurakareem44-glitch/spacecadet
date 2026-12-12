import { APK_DOWNLOAD_URL } from '../lib/appDownload';
import { IconArrowRight } from './icons';

/**
 * "Download the Android app" CTA. Shared by the homepage seller band and
 * the footer so version bumps touch one config file only.
 * variant="dark" — bordered button on the near-black band.
 * variant="light" — forest button for light surfaces (download page).
 */
export function DownloadAppButton({
  locale,
  variant = 'dark',
  className = '',
  showNote = false,
}: {
  locale: 'en' | 'sw';
  variant?: 'dark' | 'light';
  className?: string;
  showNote?: boolean;
}) {
  const sw = locale === 'sw';
  const label = sw ? 'Pakua programu ya Android' : 'Download the Android app';
  const base =
    'inline-flex min-h-12 items-center gap-2 px-6 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
  const styles =
    variant === 'dark'
      ? `${base} border border-white/30 text-white hover:border-white/60 focus-visible:outline-sc-brand-lime ${className}`
      : `${base} bg-sc-brand-primary text-white hover:bg-sc-brand-primary-hover focus-visible:outline-sc-brand-emerald ${className}`;

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <a href={APK_DOWNLOAD_URL} download="spacecadet.apk" className={styles}>
        {label}
        <IconArrowRight size={17} aria-hidden="true" />
      </a>
      {showNote ? (
        <span className="text-xs text-sc-neutral-500" role="note">
          {sw
            ? 'Android 8.0+ · 27 MB · arm64'
            : 'Android 8.0+ · 27 MB · 64-bit phones'}
        </span>
      ) : null}
    </span>
  );
}
