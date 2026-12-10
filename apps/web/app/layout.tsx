import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { Header } from '../components/Header';
import { dict, getLocale } from '../lib/i18n';

export const metadata: Metadata = {
  title: {
    default: 'SpaceCadet — Find it. Rent it. Buy it. Sell it.',
    template: '%s · SpaceCadet',
  },
  description:
    'SpaceCadet is East Africa’s asset marketplace for stays, property, land, vehicles and equipment — launching in Mwanza, Tanzania.',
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

  return (
    <html lang={locale}>
      <body className="min-h-screen flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:text-[#0b2a4a]"
        >
          Skip to content
        </a>
        <Header
          locale={locale}
          labels={{ signIn: t.signIn, signOut: t.signOut, mySpace: t.mySpace, operations: t.operations, sell: t.sell }}
        />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6" tabIndex={-1}>
          {children}
        </main>
        <footer className="border-t border-[#e7e2d6] bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 text-sm text-slate-600">
            <span className="font-semibold text-[#0b2a4a]">SpaceCadet</span>
            <span>{t.tagline}</span>
            <span className="ml-auto">{t.footerNote}</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
