/**
 * Public homepage (SPEC §18.2, Directive §3.2): hero search with suggestions,
 * category discovery, fresh listings, popular localities, trust messaging,
 * seller onboarding CTA. Server-rendered from live API data only.
 */
import { headers } from 'next/headers';
import Link from 'next/link';
import { api } from '../lib/api';
import { ListingCard } from '../components/ListingCard';
import { SearchBar } from '../components/SearchBar';
import { ErrorState } from '../components/States';
import { categoryLabels, dict, getLocale } from '../lib/i18n';

export const dynamic = 'force-dynamic';

const CATEGORY_BLURBS: Record<string, { en: string; sw: string }> = {
  stays: { en: 'Rooms, guesthouses and serviced apartments you can book online.', sw: 'Vyumba, nyumba za wageni na apartmente za huduma unazoweza kuweka nafasi mtandaoni.' },
  'residential-property': { en: 'Homes to rent or buy, across Mwanza neighbourhoods.', sw: 'Nyumba za kukodisha au kununua, katika mitaa ya Mwanza.' },
  'commercial-property': { en: 'Offices, shops and warehouses for lease or sale.', sw: 'Ofisi, maduka na ghala za kukodisha au kuuza.' },
  land: { en: 'Residential and agricultural plots — viewings and offers tracked in-app.', sw: 'Viwanja vya makazi na kilimo — kutembelewa na kupeana ofa hufuatiliwa ndani ya programu.' },
  vehicles: { en: 'Cars and vans for hire or sale, from trusted local suppliers.', sw: 'Magari ya kukodisha au kuuza, kutoka kwa watoa huduma wa ndani unaoaminika.' },
  equipment: { en: 'Construction and agricultural equipment rentals.', sw: 'Vifaa vya ujenzi na kilimo vya kukodisha.' },
};

const POPULAR_LOCALITIES = [
  { slug: 'mwanza-city-centre', name: 'Mwanza City Centre' },
  { slug: 'rock-city', name: 'Rock City' },
  { slug: 'mbugani', name: 'Mbugani' },
  { slug: 'kitangiri', name: 'Kitangiri' },
  { slug: 'nyasaka', name: 'Nyasaka' },
  { slug: 'igoma', name: 'Igoma' },
];

export default async function HomePage() {
  const locale = getLocale((await headers()).get('cookie'));
  const t = dict[locale];
  let listings: Awaited<ReturnType<typeof api.searchListings>>['items'] = [];
  let apiOnline = true;
  try {
    const result = await api.searchListings({ limit: 6 });
    listings = result.items;
  } catch {
    apiOnline = false;
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[#0b2a4a] px-6 py-10 text-white">
        <h1 className="text-3xl font-extrabold md:text-4xl">{t.heroTitle}</h1>
        <p className="mt-2 max-w-2xl text-slate-200">{t.heroSub}</p>
        <div className="mt-6 max-w-2xl [&_input]:text-slate-900 [&_button]:shrink-0">
          <SearchBar placeholder={t.searchPlaceholder} />
        </div>
        <p className="mt-3 text-sm text-slate-300">
          {locale === 'sw'
            ? 'Kuvinjari hadharani hakuhitaji akaunti. Bei huonyesha kipimo chake (kwa usiku, kwa mwezi, jumla) na sarafu.'
            : 'Public browsing needs no account. Prices show their unit (per night, per month, total) and currency.'}
        </p>
      </section>

      <section aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="text-xl font-bold text-[#0b2a4a]">{t.browseCategories}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(CATEGORY_BLURBS).map(([slug, blurb]) => (
            <Link key={slug} href={`/listings?category=${slug}`} className="sc-card sc-card-hover p-5 focus-visible:outline-3 focus-visible:outline-[#0e7c7b]">
              <h3 className="font-semibold text-[#0b2a4a]">{categoryLabels[locale][slug] ?? slug}</h3>
              <p className="mt-1 text-sm text-slate-600">{locale === 'sw' ? blurb.sw : blurb.en}</p>
            </Link>
          ))}
          <div className="sc-card bg-[#f6f1e7] p-5">
            <h3 className="font-semibold text-[#0b2a4a]">
              {locale === 'sw' ? 'Unauza au unakodisha?' : 'Selling or renting out?'}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {locale === 'sw'
                ? 'Unda tangazo mara moja — linaonekana hapa na kwenye programu ya Android. Uwekeaji nafasi mtandaoni huwezeshwa kwa malazi na watoa huduma wa magari walioidhinishwa.'
                : 'Create a listing once — it appears here and in the Android app. Managed booking is enabled for approved accommodation and vehicle suppliers.'}
            </p>
            <Link href="/sell" className="mt-3 inline-block font-semibold text-[#0e7c7b] hover:underline">
              {locale === 'sw' ? 'Anza kuuza →' : 'Start selling →'}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="featured-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="featured-heading" className="text-xl font-bold text-[#0b2a4a]">{t.freshListings}</h2>
          <Link href="/listings" className="text-sm font-semibold text-[#0e7c7b] hover:underline">{t.viewAll} →</Link>
        </div>
        {!apiOnline ? (
          <div className="mt-4">
            <ErrorState
              title={locale === 'sw' ? 'Data ya soko haijawasiliana kwa sasa.' : 'Marketplace data is unavailable right now.'}
              hint={locale === 'sw' ? 'Jaribu tena muda mfupi — hatukuonyeshi data ya zamani kana kwamba ni ya sasa.' : 'The API could not be reached. We never show stale data as if it were live.'}
            />
          </div>
        ) : listings.length === 0 ? (
          <p className="sc-card mt-4 p-5 text-slate-700">
            {locale === 'sw' ? 'Hakuna matangazo yaliyochapishwa bado.' : 'No published listings yet.'}
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} locale={locale} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="localities-heading">
        <h2 id="localities-heading" className="text-xl font-bold text-[#0b2a4a]">
          {locale === 'sw' ? 'Maeneo maarufu Mwanza' : 'Popular locations in Mwanza'}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {POPULAR_LOCALITIES.map((loc) => (
            <Link key={loc.slug} href={`/listings?localitySlug=${loc.slug}`} className="sc-chip focus-visible:outline-3">
              📍 {loc.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-labelledby="how-heading">
        <h2 id="how-heading" className="sr-only">{t.howItWorks}</h2>
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">1. {locale === 'sw' ? 'Malazi na kukodisha kunakoweza kuwekewa nafasi' : 'Bookable stays & hires'}</h3>
          <p className="mt-1 text-sm text-slate-600">
            {locale === 'sw'
              ? 'Malazi na magari yaliyoidhinishwa yanaweza kuwekewa nafasi na kulipwa mtandaoni. Nafasi huisha kwa haki — hakuna kuweka nafasi mara mbili.'
              : 'Approved stays and vehicle hires can be held and paid for online. Holds expire fairly — no double bookings.'}
          </p>
        </div>
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">2. {locale === 'sw' ? 'Maswali na kutembelewa' : 'Enquiries & viewings'}</h3>
          <p className="mt-1 text-sm text-slate-600">
            {locale === 'sw'
              ? 'Ardhi, nyumba na mauzo hupitia maswali, kutembelewa na ofa zilizorekodiwa — bila shinikizo la nje ya jukwaa.'
              : 'Land, property and sales run through enquiries, viewings and recorded offers — no surprise off-platform pressure.'}
          </p>
        </div>
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">3. {locale === 'sw' ? 'Dalili za uaminifu za kweli' : 'Honest trust signals'}</h3>
          <p className="mt-1 text-sm text-slate-600">
            {locale === 'sw'
              ? 'Beji husema kilichokaguliwa hasa (utambulisho, mamlaka, hati) — kamwe “imehakikishwa kisheria” ya jumla.'
              : 'Badges say exactly what was checked (identity, authority, documents) — never a vague “legally verified”.'}
          </p>
        </div>
      </section>
    </div>
  );
}
