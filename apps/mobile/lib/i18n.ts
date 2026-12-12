/**
 * Mobile EN/SW strings (SPEC §10.4, Directive §10/§11). Locale persists in
 * SecureStore; country/currency never inferred from locale.
 */
import * as SecureStore from 'expo-secure-store';

export type Locale = 'en' | 'sw';

const KEY = 'spacecadet_locale';

export async function getLocale(): Promise<Locale> {
  const v = await SecureStore.getItemAsync(KEY).catch(() => null);
  return v === 'sw' ? 'sw' : 'en';
}

export async function setLocale(locale: Locale): Promise<void> {
  await SecureStore.setItemAsync(KEY, locale);
}

export const STRINGS = {
  en: {
    tagline: 'Find it. Rent it. Buy it. Sell it.',
    searchPlaceholder: 'Search stays, land, cars…',
    search: 'Search',
    retry: 'Retry',
    noResults: 'No published listings match',
    noResultsHint: 'Try a different category — nightly and monthly prices are never mixed.',
    signIn: 'Sign in',
    signOut: 'Sign out',
    mySpace: 'My SpaceCadet',
    save: 'Save',
    saved: 'Saved',
    report: 'Report',
    holdAndPay: 'Hold & pay',
    checkAvailability: 'Check availability',
    datesTaken: 'Those dates overlap an existing reservation.',
    datesFree: 'Dates look free — the server confirms on hold.',
    sendEnquiry: 'Send enquiry',
    yourBookings: 'Your bookings',
    noBookings: 'No bookings yet. Holds appear here with live status and price snapshots.',
    savedListings: 'Saved listings',
    noSaved: 'Nothing saved yet — tap Save on any listing.',
    sortLabel: 'Sort',
    explore: 'Explore',
    activity: 'Activity',
    messages: 'Messages',
    savedTab: 'Saved',
    profileTab: 'Profile',
    cancelBooking: 'Cancel booking',
    keepBooking: 'Keep booking',
    bookingCancelled: 'Booking cancelled.',
    relatedListings: 'You may also like',
    recommended: 'Recommended for you',
    newest: 'Newest',
    priceUp: 'Price ↑',
    priceDown: 'Price ↓',
    typeMessage: 'Message…',
    send: 'Send',
    noConversations: 'No conversations yet. Send an enquiry from a listing and the seller replies here.',
    onlineNow: 'Typing…',
  },
  sw: {
    tagline: 'Tafuta. Kodi. Nunua. Uza.',
    searchPlaceholder: 'Tafuta malazi, ardhi, magari…',
    search: 'Tafuta',
    retry: 'Jaribu tena',
    noResults: 'Hakuna matangazo yaliyochapishwa yanayolingana',
    noResultsHint: 'Jaribu kipengele kingine — bei za usiku na za mwezi hazichanganywi.',
    signIn: 'Ingia',
    signOut: 'Ondoka',
    mySpace: 'SpaceCadet Yangu',
    save: 'Hifadhi',
    saved: 'Imehifadhiwa',
    report: 'Ripoti',
    holdAndPay: 'Weka nafasi na lipa',
    checkAvailability: 'Kagua upatikanaji',
    datesTaken: 'Tarehe hizo zinagongana na nafasi iliyopo.',
    datesFree: 'Tarehe zinaonekana wazi — seva itathibitisha.',
    sendEnquiry: 'Tuma swali',
    yourBookings: 'Nafasi zako',
    noBookings: 'Hakuna nafasi bado. Zitaonekana hapa na hali ya moja kwa moja.',
    savedListings: 'Matangazo yaliyohifadhiwa',
    noSaved: 'Hakuna kilichohifadhiwa bado — gusa Hifadhi kwenye tangazo.',
    sortLabel: 'Panga kwa',
    explore: 'Gundua',
    activity: 'Shughuli',
    messages: 'Ujumbe',
    savedTab: 'Iliyohifadhiwa',
    profileTab: 'Wasifu',
    cancelBooking: 'Ghairi nafasi',
    keepBooking: 'Endeleza nafasi',
    bookingCancelled: 'Nafasi imeghairiwa.',
    relatedListings: 'Unaweza pia kupenda',
    recommended: 'Imependekezwa kwako',
    newest: 'Mpya',
    priceUp: 'Bei ↑',
    priceDown: 'Bei ↓',
    typeMessage: 'Ujumbe…',
    send: 'Tuma',
    noConversations: 'Hakuna mazungumzo bado. Tuma swali kutoka tangazo na muuzaji atajibu hapa.',
    onlineNow: 'Anaandika…',
  },
} as const;

/** Widened shape so screens can accept either locale's strings. */
export type MobileStrings = { [K in keyof (typeof STRINGS)['en']]: string };
