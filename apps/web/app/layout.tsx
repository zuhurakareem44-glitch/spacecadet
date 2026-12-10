import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { NavAuth } from '../components/NavAuth';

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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <header className="bg-[#0b2a4a] text-white">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-extrabold tracking-tight" aria-label="SpaceCadet home">
              Space<span className="text-[#e8a33d]">Cadet</span>
            </Link>
            <nav className="hidden items-center gap-4 text-sm md:flex" aria-label="Primary">
              <Link className="hover:text-[#e8a33d]" href="/listings?category=stays">Stays</Link>
              <Link className="hover:text-[#e8a33d]" href="/listings?category=residential-property">Property</Link>
              <Link className="hover:text-[#e8a33d]" href="/listings?category=land">Land</Link>
              <Link className="hover:text-[#e8a33d]" href="/listings?category=vehicles">Vehicles</Link>
              <Link className="hover:text-[#e8a33d]" href="/listings?category=equipment">Equipment</Link>
            </nav>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <NavAuth />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
        <footer className="border-t border-[#e7e2d6] bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 text-sm text-slate-600">
            <span className="font-semibold text-[#0b2a4a]">SpaceCadet</span>
            <span>Find it. Rent it. Buy it. Sell it.</span>
            <span className="ml-auto">Launching in Mwanza, Tanzania · Prices in TZS unless shown otherwise</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
