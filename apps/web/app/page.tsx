/**
 * Public homepage: architectural hero with dimensional geometry, prominent
 * search, sharp bento categories, real listing rows, popular localities,
 * how-it-works and seller acquisition. Server-rendered from live API data
 * only — no invented listings; sparse inventory gets an honest explanation.
 */
import Link from 'next/link';
import { headers } from 'next/headers';
import { api } from '../lib/api';
import { ListingCard } from '../components/ListingCard';
import { SearchBar } from '../components/SearchBar';
import { HeroGeometry } from '../components/HeroGeometry';
import { ErrorState } from '../components/States';
import {
  IconArrowRight,
  IconBed,
  IconBuilding,
  IconCalendar,
  IconCar,
  IconHome,
  IconLand,
  IconMapPin,
  IconShield,
  IconTag,
  IconWrench,
} from '../components/icons';
import { categoryLabels, dict, getLocale } from '../lib/i18n';

export const dynamic = 'force-dynamic';

const CATEGORY_BLURBS: Record<string, { en: string; sw: string }> = {
  stays: { en: 'Rooms, guesthouses and serviced apartments you can book online.', sw: 'Vyumba, nyumba za wageni na apartmente za huduma unazoweza kuweka nafasi mtandaoni.' },
  'residential-property': { en: 'Homes to rent or buy, across East African neighbourhoods.', sw: 'Nyumba za kukodisha au kununua, katika mitaa ya Afrika Mashariki.' },
  'commercial-property': { en: 'Offices, shops and warehouses for lease or sale.', sw: 'Ofisi, maduka na ghala za kukodisha au kuuza.' },
  land: { en: 'Residential and agricultural plots. Viewings and offers are tracked in the app.', sw: 'Viwanja vya makazi na kilimo. Kutembelewa na kupeana ofa hufuatiliwa ndani ya programu.' },
  vehicles: { en: 'Cars and vans for hire or sale, from trusted local suppliers.', sw: 'Magari ya kukodisha au kuuza, kutoka kwa watoa huduma wa ndani unaoaminika.' },
  equipment: { en: 'Construction and agricultural equipment rentals.', sw: 'Vifaa vya ujenzi na kilimo vya kukodisha.' },
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  stays: <IconBed size={22} />,
  'residential-property': <IconHome size={22} />,
  'commercial-property': <IconBuilding size={22} />,
  land: <IconLand size={22} />,
  vehicles: <IconCar size={22} />,
  equipment: <IconWrench size={22} />,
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
  const sw = locale === 'sw';
  let listings: Awaited<ReturnType<typeof api.searchListings>>['items'] = [];
  let apiOnline = true;
  try {
    const result = await api.searchListings({ limit: 8 });
    listings = result.items;
  } catch {
    apiOnline = false;
  }

  return (
    <div className="space-y-14 lg:space-y-20">
      {/* ── Hero: dimensional geometry, oversized type, search ─────────── */}
      <section className="relative -mx-4 overflow-hidden border-b border-sc-neutral-200 px-4 pb-14 pt-10 sm:-mx-6 sm:px-6 sm:pt-16 lg:-mx-10 lg:px-10 lg:pb-20">
        <HeroGeometry />
        <div className="relative max-w-3xl">
          <p className="inline-flex items-center gap-2 border border-sc-neutral-200 bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-sc-brand-forest backdrop-blur">
            <span className="h-1.5 w-1.5 bg-sc-brand-lime" aria-hidden="true" />
            {sw ? 'Afrika Mashariki' : 'East Africa'}
          </p>
          <h1 className="mt-5 font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-sc-neutral-900 sm:text-6xl lg:text-7xl">
            {sw ? (
              <>
                Tafuta. Kodi.
                <br />
                Nunua. <span className="sc-gradient-text">Uza.</span>
              </>
            ) : (
              <>
                Find it. Rent it.
                <br />
                Buy it. <span className="sc-gradient-text">Sell it.</span>
              </>
            )}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-sc-neutral-600 sm:text-lg">
            {t.heroSub}
          </p>
          <div className="mt-8 max-w-xl">
            <SearchBar placeholder={t.searchPlaceholder} locale={locale} />
          </div>
          <p className="mt-4 text-sm text-sc-neutral-500">
            {sw
              ? 'Kuvinjari hadharani hakuhitaji akaunti. Bei huonyesha kipimo chake na sarafu.'
              : 'Browsing is public. No account needed. Every price shows its unit and currency.'}
          </p>
        </div>
      </section>

      {/* ── Categories: sharp bento grid, hairline divisions ───────────── */}
      <section aria-labelledby="categories-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-sc-neutral-200 pb-3">
          <h2 id="categories-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
            {t.browseCategories}
          </h2>
          <Link href="/listings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
            {t.viewAll} <IconArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <div className="sc-stagger mt-0 grid border-b border-l border-r border-sc-neutral-200 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(CATEGORY_BLURBS).map(([slug, blurb], i) => (
            <Link
              key={slug}
              href={`/listings?category=${slug}`}
              className={`group relative flex items-start gap-4 border-sc-neutral-200 p-6 transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald focus-visible:-outline-offset-2 ${
                i % 3 !== 2 ? 'lg:border-r' : ''
              } ${i % 2 === 0 ? 'sm:border-r lg:border-r-0' : ''} ${i < 3 ? 'border-b lg:border-b' : 'border-b sm:border-b'} ${
                i < 4 ? 'sm:border-b' : ''
              }`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-neutral-25 text-sc-brand-forest" aria-hidden="true">
                {CATEGORY_ICONS[slug]}
              </span>
              <span>
                <span className="block font-display text-[17px] font-bold text-sc-neutral-900">
                  {categoryLabels[locale][slug] ?? slug}
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-sc-neutral-600">
                  {sw ? blurb.sw : blurb.en}
                </span>
              </span>
              {/* Hover keeps the tile flat; the hairline grid does the talking. */}
            </Link>
          ))}
        </div>
      </section>

      {/* ── Fresh listings ─────────────────────────────────────────────── */}
      <section aria-labelledby="featured-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-sc-neutral-200 pb-3">
          <h2 id="featured-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
            {t.freshListings}
          </h2>
          <Link href="/listings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
            {t.viewAll} <IconArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {!apiOnline ? (
          <div className="mt-5">
            <ErrorState
              title={sw ? 'Data ya soko haipatikani kwa sasa.' : 'Marketplace data is unavailable right now.'}
              hint={sw ? 'Jaribu tena muda mfupi — hatukuonyeshi data ya zamani kana kwamba ni ya sasa.' : 'The API could not be reached. We never show stale data as if it were live.'}
            />
          </div>
        ) : listings.length === 0 ? (
          <div className="sc-card mt-5 px-6 py-10 text-center">
            <p className="font-semibold text-sc-neutral-900">
              {sw ? 'Hakuna matangazo yaliyochapishwa bado.' : 'No published listings yet.'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-sc-neutral-600">
              {sw
                ? 'Afrika Mashariki ni mahali pa kuanzia. Tafuta kategoria, ulizia kinachotafutwa, au kuwa wa kwanza kuorodhesha.'
                : 'East Africa is where we start. Browse a category, enquire about what you need, or be the first to list.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/listings" className="sc-btn-ghost">{sw ? 'Vinjari kila kitu' : 'Browse everything'}</Link>
              <Link href="/sell" className="sc-btn-primary">{sw ? 'Orodhesha mali' : 'List an asset'}</Link>
            </div>
          </div>
        ) : (
          <div className="sc-stagger mt-6 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} locale={locale} />
            ))}
          </div>
        )}
      </section>

      {/* ── Popular localities: regional population hubs, still Mwanza
          neighbourhoods since that is the seeded inventory's home city. */}
      <section aria-labelledby="localities-heading">
        <h2 id="localities-heading" className="border-b border-sc-neutral-200 pb-3 font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Maeneo maarufu Afrika Mashariki' : 'Popular locations across East Africa'}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {POPULAR_LOCALITIES.map((loc) => (
            <Link key={loc.slug} href={`/listings?localitySlug=${loc.slug}`} className="sc-chip focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
              <IconMapPin size={15} className="text-sc-brand-emerald" aria-hidden="true" />
              {loc.name}
            </Link>
          ))}
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-sc-neutral-500">
          {sw
            ? 'Soko yetu inaanza Mwanza na inapanua taratibu kote Afrika Mashariki — miji hii ndiyo mahali pa kuanzia.'
            : 'We launch from Mwanza and expand steadily across East Africa — these neighbourhoods are where the first listings live.'}
        </p>
      </section>

      {/* ── How it works: numbered editorial rows over hairlines ───────── */}
      <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-28">
        <div className="grid gap-8 lg:grid-cols-[280px_1fr] lg:gap-14">
          <div>
            <h2 id="how-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
              {t.howItWorks}
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-sc-neutral-600">
              {sw
                ? 'Kila aina ya mali hutumia njia inayofaa. Hakuna muamala unaochanganywa na mwingine.'
                : 'Each asset type follows the route that fits it. Nothing is forced into the wrong flow.'}
            </p>
          </div>
          <ol className="divide-y divide-sc-neutral-200 border-y border-sc-neutral-200">
            <li className="flex gap-5 py-6">
              <span className="tnum font-display text-2xl font-extrabold leading-none text-sc-brand-lime-300" aria-hidden="true">01</span>
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                  <IconCalendar size={18} className="text-sc-brand-emerald" aria-hidden="true" />
                  {sw ? 'Okaweka nafasi mtandaoni' : 'Book online'}
                </h3>
                <p className="mt-1 max-w-lg text-[15px] leading-relaxed text-sc-neutral-600">
                  {sw
                    ? 'Malazi na magari yaliyoidhinishwa yanaweza kushikiliwa kwa dakika 30 kisha kulipwa mtandaoni. Nafasi huisha zenyewe, hivyo hakuna kuweka nafasi mara mbili.'
                    : 'Approved stays and vehicle hires hold for 30 minutes, then confirm after payment. Holds expire on their own, so double bookings cannot happen.'}
                </p>
              </div>
            </li>
            <li className="flex gap-5 py-6">
              <span className="tnum font-display text-2xl font-extrabold leading-none text-sc-brand-emerald" aria-hidden="true">02</span>
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                  <IconTag size={18} className="text-sc-brand-emerald" aria-hidden="true" />
                  {sw ? 'Uliza, tembelea, toa ofa' : 'Enquire, view, offer'}
                </h3>
                <p className="mt-1 max-w-lg text-[15px] leading-relaxed text-sc-neutral-600">
                  {sw
                    ? 'Ardhi, nyumba na mauzo hupitia maswali, kutembelewa na ofa zilizorekodiwa hapa. Unaona kila hatua.'
                    : 'Land, homes and sales run through enquiries, viewings and recorded offers here. You can see every step.'}
                </p>
              </div>
            </li>
            <li className="flex gap-5 py-6">
              <span className="tnum font-display text-2xl font-extrabold leading-none text-sc-brand-forest" aria-hidden="true">03</span>
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                  <IconShield size={18} className="text-sc-brand-emerald" aria-hidden="true" />
                  {sw ? 'Uthibitisho unaosema ukweli' : 'Verification that says what it means'}
                </h3>
                <p className="mt-1 max-w-lg text-[15px] leading-relaxed text-sc-neutral-600">
                  {sw
                        ? 'Beji husema kilichokaguliwa hasa, kama utambulisho, mamlaka au hati. Kamwe hatusemi “imehakikishwa kisheria” bila sababu.'
                        : 'A badge names what was actually checked, such as identity, seller authority, or documents. We never claim “legally verified” without grounds.'}
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      {/* ── Seller acquisition: flat dark band, no grid ────────────────── */}
      <section className="relative -mx-4 bg-sc-brand-ink px-4 py-12 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 lg:py-16" aria-labelledby="sell-heading">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C5F36B]/70 to-transparent" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center gap-6">
          <div className="min-w-64 max-w-xl flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C5F36B]">
              {sw ? 'Kwa wauzaji' : 'For sellers'}
            </p>
            <h2 id="sell-heading" className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {sw ? 'Una mali ya kuuza au kukodisha?' : 'Have something to sell or rent out?'}
            </h2>
            <p className="mt-2 leading-relaxed text-white/60">
              {sw
                ? 'Unda tangazo mara moja. Linaonekana kwenye tovuti na programu ya Android. Malazi na huduma za magari zilizoidhinishwa zinaweza kuwekewa nafasi mtandaoni.'
                : 'List once and it appears on the website and in the Android app. Approved stays and vehicle hires can take bookings online.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/sell" className="inline-flex min-h-12 items-center gap-2 bg-sc-brand-lime px-7 text-sm font-bold text-sc-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sc-brand-lime">
              {sw ? 'Anza kuuza' : 'Start selling'} <IconArrowRight size={17} aria-hidden="true" />
            </Link>
            <a
              href="/download/spacecadet.apk"
              download="spacecadet.apk"
              className="inline-flex min-h-12 items-center gap-2 border border-white/30 px-6 text-sm font-bold text-white transition-colors hover:border-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sc-brand-lime"
            >
              {sw ? 'Pakua programu ya Android' : 'Download the Android app'}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
