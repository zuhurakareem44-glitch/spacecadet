/**
 * Lightweight EN/SW localization (SPEC §10.4, Directive §10).
 * Strings live here as a typed dictionary; locale persists in a cookie so
 * SSR pages and client components agree. Country/currency are NEVER inferred
 * from locale — they come from the listing/API data (§10.4).
 */
export type Locale = 'en' | 'sw';

export const LOCALES: readonly Locale[] = ['en', 'sw'] as const;

export const dict = {
  en: {
    tagline: 'Find it. Rent it. Buy it. Sell it.',
    heroTitle: 'Find it. Rent it. Buy it. Sell it.',
    heroSub:
      'Stays, homes, land, vehicles and equipment across East Africa. Book approved stays and hires online. For everything else, enquire, arrange a viewing, or make an offer, all recorded here.',
    searchPlaceholder: 'Search stays, land, cars… (try “RAV4”)',
    search: 'Search',
    allCategories: 'All categories',
    browseCategories: 'Browse categories',
    freshListings: 'Fresh listings across East Africa',
    viewAll: 'View all',
    bookOnline: 'Book online',
    enquiryOnly: 'Enquiry only',
    makeOffer: 'Make an offer',
    offPlatform: 'Off-platform deal',
    signIn: 'Sign in',
    signOut: 'Sign out',
    mySpace: 'My SpaceCadet',
    operations: 'Operations',
    sell: 'Sell / Rent out',
    howItWorks: 'How SpaceCadet works',
    footerNote: 'Serving East Africa · Prices always show their currency and unit',
    sortBy: 'Sort by',
    sortRelevance: 'Most relevant',
    sortNewest: 'Newest first',
    sortPriceAsc: 'Price: low to high',
    sortPriceDesc: 'Price: high to low',
    keyword: 'Keyword',
    category: 'Category',
    howYouTransact: 'How you transact',
    priceUnit: 'Price unit',
    anyUnit: 'Any unit',
    perNight: 'Per night',
    perDay: 'Per day',
    perMonth: 'Per month',
    totalPrice: 'Total price',
    listView: 'List',
    mapView: 'Map',
    clearFilters: 'Clear filters',
    noResults: 'No results match those filters',
    noResultsHint: 'Try a different category, or remove the price unit filter. Nightly and monthly prices are kept separate.',
    publishedResults: (n: number, q?: string) => `${n} published result${n === 1 ? '' : 's'}${q ? ` for “${q}”` : ''} across East Africa`,
    save: 'Save',
    saved: 'Saved',
    report: 'Report',
    related: 'Related listings',
    offers: 'Offers',
    trustTitle: 'Trust, precisely stated',
    aboutListing: 'About this listing',
    status: 'Status',
    country: 'Country',
    language: 'Language',
    publishedOn: 'Published',
    unavailable: 'This listing is not currently available',
    holdAndPay: 'Hold & pay',
    from: 'From',
    to: 'To',
    messageToSeller: 'Message to seller',
    sendEnquiry: 'Send enquiry',
  },
  sw: {
    tagline: 'Tafuta. Kodi. Nunua. Uza.',
    heroTitle: 'Tafuta. Kodi. Nunua. Uza.',
    heroSub:
      'Malazi, nyumba, ardhi, magari na vifaa Afrika Mashariki nzima. Weka nafasi mtandaoni kwa malazi na kukodisha vilivyoidhinishwa. Kwa mengine, uliza, pangilia kutembelewa, au toa ofa, yote yakirekodiwa hapa.',
    searchPlaceholder: 'Tafuta malazi, ardhi, magari… (jaribu “RAV4”)',
    search: 'Tafuta',
    allCategories: 'Vipengele vyote',
    browseCategories: 'Vinjari vipengele',
    freshListings: 'Matangazo mapya Afrika Mashariki',
    viewAll: 'Ona yote',
    bookOnline: 'Weka nafasi mtandaoni',
    enquiryOnly: 'Maswali tu',
    makeOffer: 'Toa ofa',
    offPlatform: 'Muamala nje ya jukwaa',
    signIn: 'Ingia',
    signOut: 'Ondoka',
    mySpace: 'SpaceCadet Yangu',
    operations: 'Uendeshaji',
    sell: 'Uza / Kodisha',
    howItWorks: 'Jinsi SpaceCadet inavyofanya kazi',
    footerNote: 'Inayohudumia Afrika Mashariki · Bei huonyesha sarafu na kipimo chake kila wakati',
    sortBy: 'Panga kwa',
    sortRelevance: 'Inayofaa zaidi',
    sortNewest: 'Mpya kwanza',
    sortPriceAsc: 'Bei: chini hadi juu',
    sortPriceDesc: 'Bei: juu hadi chini',
    keyword: 'Neno muhimu',
    category: 'Kipengele',
    howYouTransact: 'Jinsi unavyofanya muamala',
    priceUnit: 'Kipimo cha bei',
    anyUnit: 'Kipimo chochote',
    perNight: 'Kwa usiku',
    perDay: 'Kwa siku',
    perMonth: 'Kwa mwezi',
    totalPrice: 'Bei jumla',
    listView: 'Orodha',
    mapView: 'Ramani',
    clearFilters: 'Futa vichungi',
    noResults: 'Hakuna matokeo yanayolingana na vichungi hivyo',
    noResultsHint: 'Jaribu kipengele kingine, au ondoa kichungi cha kipimo cha bei. Bei za usiku na za mwezi hutenganishwa.',
    publishedResults: (n: number, q?: string) => `${n} matokeo yaliyochapishwa${q ? ` kwa “${q}”` : ''} Afrika Mashariki`,
    save: 'Hifadhi',
    saved: 'Imehifadhiwa',
    report: 'Ripoti',
    related: 'Matangazo yanayohusiana',
    offers: 'Ofa',
    trustTitle: 'Uaminifu, ukielezwa kwa usahihi',
    aboutListing: 'Kuhusu tangazo hili',
    status: 'Hali',
    country: 'Nchi',
    language: 'Lugha',
    publishedOn: 'Imechapishwa',
    unavailable: 'Tangazo hili halipatikani kwa sasa',
    holdAndPay: 'Weka nafasi na lipa',
    from: 'Kuanzia',
    to: 'Mpaka',
    messageToSeller: 'Ujumbe kwa muuzaji',
    sendEnquiry: 'Tuma swali',
  },
} as const;

export type Dictionary = (typeof dict)['en'];

export function isLocale(value: string | undefined): value is Locale {
  return value === 'en' || value === 'sw';
}

export function getLocale(cookieHeader?: string | null): Locale {
  if (!cookieHeader) return 'en';
  const match = /(?:^|;\s*)sc-locale=(en|sw)(?:;|$)/.exec(cookieHeader);
  return match?.[1] === 'sw' ? 'sw' : 'en';
}

/** Client-side locale: reads the same sc-locale cookie the server uses. */
export function getLocaleClient(): Locale {
  if (typeof document === 'undefined') return 'en';
  return getLocale(document.cookie);
}

/** Category labels per locale (taxonomy slugs stay stable — §18.1). */
export const categoryLabels: Record<Locale, Record<string, string>> = {
  en: {
    stays: 'Stays',
    'residential-property': 'Residential property',
    'commercial-property': 'Commercial property',
    land: 'Land',
    vehicles: 'Vehicles',
    equipment: 'Equipment',
    other: 'Other assets',
  },
  sw: {
    stays: 'Malazi',
    'residential-property': 'Nyumba za makazi',
    'commercial-property': 'Mali ya biashara',
    land: 'Ardhi',
    vehicles: 'Magari',
    equipment: 'Vifaa',
    other: 'Mali nyingine',
  },
};
