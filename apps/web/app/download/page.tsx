/**
 * Android app download page. The APK is a GitHub Actions release artifact
 * (see lib/appDownload.ts for the single source of truth); this page adds
 * honest install guidance — the build is signed with the Expo template
 * debug key, so Android will ask to allow installs from the browser, and
 * 32-bit-only phones cannot use the arm64 build. No invented claims:
 * system requirements reflect the actual release artifact.
 */
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { DownloadAppButton } from '../../components/DownloadAppButton';
import { IconCheck, IconShield } from '../../components/icons';
import { APP_VERSION, RELEASES_URL } from '../../lib/appDownload';
import { getLocale } from '../../lib/i18n';

export const metadata: Metadata = {
  title: 'Download the Android app',
  description:
    'Install SpaceCadet on Android: browse stays, homes, land, vehicles and equipment, and manage bookings and enquiries from your phone.',
};

export default async function DownloadPage() {
  const locale = getLocale((await headers()).get('cookie'));
  const sw = locale === 'sw';

  const steps = sw
    ? [
        'Gusa kitufe cha kupakua hapa chini. Pakua faili la spacecadet.apk (MB 27).',
        'Fungua faili lililopakuliwa. Android itaomba ruhusa ya kusakinisha kutoka kwenye kivinjari chako — ruhusu mara moja.',
        'Gusa “Sakinisha”. Programu itafunguka na unaweza kuingia au kuvinjari tangazo bila kuingia.',
      ]
    : [
        'Tap the download button below. It fetches spacecadet.apk (27 MB).',
        'Open the downloaded file. Android will ask permission to install from your browser — allow it once.',
        'Tap “Install”. The app opens and you can browse listings right away, or sign in to book.',
      ];

  const features = sw
    ? [
        'Tafuta malazi, nyumba, ardhi, magari na vifaa — bei kila wakati na sarafu na kipimo chake.',
        'Weka nafasi za mtandaoni kwa huduma za magari na malazi zilizoidhinishwa; hali ya nafasi huangaliwa kabla ya kuweka.',
        'Tuma maswali, zungumza na muuzaji kwenye Ujumbe, ghairi nafasi, na fuatilia yote mahali pa “Shughuli”.',
        'Hifadhi tangazo unalopenda, ona vilivyopendekezwa ndani ya tangazo, na endelea ulipoishia.',
      ]
    : [
        'Browse stays, homes, land, vehicles and equipment — prices always show currency and unit.',
        'Place holds on approved managed bookings; taken dates are checked before you commit.',
        'Message sellers in-app, cancel bookings you no longer need, and track everything under Activity.',
        'Save favourites, see recommendations inside each listing, and pick up where you left off.',
      ];

  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <div>
        <p className="text-sm font-semibold text-sc-brand-forest">
          {sw ? 'Programu ya Android' : 'Android app'}
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-sc-neutral-900 sm:text-4xl">
          {sw ? 'Pakua SpaceCadet kwenye simu yako' : 'Get SpaceCadet on your phone'}
        </h1>
        <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-sc-neutral-600">
          {sw
            ? 'Toleo la Android la soko letu — tangazo hilo hilo, kwenye mfuko wako. Toleo la sasa: '
            : 'The Android edition of our marketplace — the same listings, in your pocket. Current version: '}
          v{APP_VERSION}
          {sw ? '. Inaunganishwa na seva yetu ya moja kwa moja.' : '. It connects straight to our live service.'}
        </p>
        <div className="mt-6">
          <DownloadAppButton locale={locale} variant="light" showNote />
        </div>
      </div>

      <section aria-labelledby="install-heading">
        <h2 id="install-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Jinsi ya kusakinisha' : 'How to install'}
        </h2>
        <ol className="mt-4 space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-sc-neutral-700">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sc-brand-lime-50 text-xs font-bold text-sc-brand-forest"
              >
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-sc-neutral-500">
          <IconShield size={16} className="mt-0.5 shrink-0 text-sc-brand-forest" aria-hidden="true" />
          <span>
            {sw
              ? 'Toleo hili limejengwa kwa simu za kisasa za 64-bit (processor za arm64) zenye Android 8.0 au mpya zaidi. Hakuna akaunti ya Google inayohitajika kufungua wala kusakinisha.'
              : 'This build targets modern 64-bit phones (arm64 processors) running Android 8.0 or newer. No Google account is needed to download or install it.'}
          </span>
        </p>
      </section>

      <section aria-labelledby="features-heading">
        <h2 id="features-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Unaweza kufanya nini kwenye programu' : 'What you can do in the app'}
        </h2>
        <ul className="mt-4 space-y-3">
          {features.map((f) => (
            <li key={f} className="flex gap-3 text-[15px] leading-relaxed text-sc-neutral-700">
              <IconCheck size={18} className="mt-0.5 shrink-0 text-sc-brand-forest" aria-hidden="true" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="web-heading" className="border-t border-sc-neutral-200 pt-8">
        <h2 id="web-heading" className="font-display text-xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Unapendelea wavuti?' : 'Prefer the web?'}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-sc-neutral-700">
          {sw ? 'Programu na wavuti hutumia akaunti moja na data moja. Endelea kuvinjari hapa, au ' : 'The app and this site share one account and one catalogue. Keep browsing here, or '}
          <Link href="/listings" className="font-semibold text-sc-brand-forest underline decoration-sc-brand-lime decoration-2 underline-offset-2 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
            {sw ? 'tazama tangazo' : 'browse listings'}
          </Link>
          {sw ? '. Matoleo ya awali na maelezo ya toleo yanaonekana kwenye ' : '. Earlier versions and release notes live on our '}
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-sc-brand-forest underline decoration-sc-brand-lime decoration-2 underline-offset-2 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          >
            {sw ? 'kurasa ya matoleo' : 'releases page'}
          </a>
          .
        </p>
      </section>
    </div>
  );
}
