import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppShell } from '../components/AppShell';
import { dict, getLocale } from '../lib/i18n';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
  weight: ['500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: {
    default: 'SpaceCadet. Find it. Rent it. Buy it. Sell it.',
    template: '%s · SpaceCadet',
  },
  description:
    'SpaceCadet is East Africa’s asset marketplace for stays, property, land, vehicles and equipment, with every deal recorded in the open.',
  manifest: '/manifest.webmanifest',
  metadataBase: new URL(process.env['NEXT_PUBLIC_APP_URL'] ?? 'http://localhost:3000'),
  openGraph: {
    title: 'SpaceCadet',
    description: 'Find it. Rent it. Buy it. Sell it.',
    type: 'website',
  },
  icons: { icon: '/icon.svg' },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get('cookie');
  const locale = getLocale(cookie);
  const t = dict[locale];
  const sw = locale === 'sw';

  const categories = [
    { slug: 'stays', label: sw ? 'Malazi' : 'Stays' },
    { slug: 'residential-property', label: sw ? 'Nyumba' : 'Homes' },
    { slug: 'commercial-property', label: sw ? 'Biashara' : 'Commercial' },
    { slug: 'land', label: sw ? 'Ardhi' : 'Land' },
    { slug: 'vehicles', label: sw ? 'Magari' : 'Vehicles' },
    { slug: 'equipment', label: sw ? 'Vifaa' : 'Equipment' },
  ];

  return (
    <html lang={locale} className={`${inter.variable} ${jakarta.variable}`}>
      <body className="flex min-h-screen flex-col bg-sc-neutral-0 font-sans text-sc-neutral-900 antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-sc-sm focus:bg-sc-neutral-900 focus:px-4 focus:py-2.5 focus:font-semibold focus:text-white"
        >
          {sw ? 'Ruka hadi maudhui' : 'Skip to content'}
        </a>
        <AppShell
          locale={locale}
          categories={categories}
          labels={{ signIn: t.signIn, signOut: t.signOut, mySpace: t.mySpace, operations: t.operations, sell: t.sell }}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
