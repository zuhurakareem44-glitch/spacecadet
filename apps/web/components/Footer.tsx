/**
 * Site footer: flat near-black, no grid pattern. Every link points at a
 * real destination — category links to filtered search, seller links to
 * the listing flow, support links to help anchors, legal to the honest
 * legal page. Layout reorganizes by width: brand + columns stack on
 * mobile, two-up on small tablets, full six-column row on desktop, so
 * links stay tappable and nothing overflows at any width.
 */
import Link from 'next/link';
import { LogoMark } from './icons';
import { IconGlobe } from './icons';

export function Footer({ locale }: { locale: 'en' | 'sw' }) {
  const sw = locale === 'sw';

  const explore = [
    { href: '/listings?category=stays', label: sw ? 'Accommodation' : 'Accommodation' },
    { href: '/listings?category=residential-property', label: sw ? 'Properties' : 'Properties' },
    { href: '/listings?category=land', label: 'Land' },
    { href: '/listings?category=vehicles', label: sw ? 'Magari' : 'Vehicles' },
    { href: '/listings?category=equipment', label: sw ? 'Vifaa' : 'Equipment' },
  ];

  const company = [
    { href: '/download', label: sw ? 'Pakua programu ya Android' : 'Get the app (Android)' },
    { href: '/help#about', label: sw ? 'Kuhusu SpaceCadet' : 'About SpaceCadet' },
    { href: '/#how-it-works', label: sw ? 'Jinsi inavyofanya kazi' : 'How it works' },
    { href: '/help#contact', label: sw ? 'Wasiliana nasi' : 'Contact' },
  ];

  const sellers = [
    { href: '/sell/new', label: sw ? 'Orodhesha mali' : 'List an asset' },
    { href: '/sell', label: sw ? 'Kuuza kwenye SpaceCadet' : 'Selling on SpaceCadet' },
    { href: '/seller', label: sw ? 'Dashibodi ya muuzaji' : 'Seller dashboard' },
    { href: '/sell/new#organization', label: sw ? 'Usimamizi wa shirika' : 'Organization accounts' },
  ];

  const support = [
    { href: '/help', label: sw ? 'Kituo cha msaada' : 'Help centre' },
    { href: '/help#safety', label: sw ? 'Usalama na uaminifu' : 'Safety and trust' },
    { href: '/help#faq', label: sw ? 'Maswali yanayoulizwa mara kwa mara' : 'Frequently asked questions' },
    { href: '/help#contact', label: sw ? 'Wasiliana na usaidizi' : 'Contact support' },
  ];

  const legal = [
    { href: '/legal#terms', label: sw ? 'Masharti ya huduma' : 'Terms of service' },
    { href: '/legal#privacy', label: sw ? 'Sera ya faragha' : 'Privacy policy' },
    { href: '/legal#cookies', label: sw ? 'Vidakuzi' : 'Cookies' },
  ];

  const columns: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
    { title: sw ? 'Gundua' : 'Explore', links: explore },
    { title: sw ? 'Kampuni' : 'Company', links: company },
    { title: sw ? 'Kwa wauzaji' : 'For sellers', links: sellers },
    { title: sw ? 'Msaada' : 'Support', links: support },
    { title: sw ? 'Kisheria' : 'Legal', links: legal },
  ];

  const linkCls =
    'block py-1.5 text-sm text-white/60 transition-colors hover:text-white/90 focus-visible:outline-2 focus-visible:outline-[#C5F36B]';

  // Bottom clearance for the fixed mobile BottomNav lives in AppShell
  // (signed-in only) — the footer itself never reserves that space.
  return (
    <footer className="border-t border-white/10 bg-sc-brand-ink">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 lg:py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(5,1fr)] lg:gap-8">
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <span className="inline-flex items-center gap-2.5">
              <LogoMark size={30} />
              <span className="font-display text-xl font-bold tracking-tight text-white">
                Space<span className="text-[#C5F36B]">Cadet</span>
              </span>
            </span>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
              {sw
                ? 'Soko la mali la Afrika Mashariki. Malazi, nyumba, ardhi, magari na vifaa, pamoja na miamala iliyorekodiwa ya wazi.'
                : 'East Africa’s marketplace for stays, homes, land, vehicles and equipment, with every deal recorded in the open.'}
            </p>
            <p className="mt-4 flex items-center gap-2 text-sm text-white/50">
              <IconGlobe size={16} className="shrink-0 text-[#C5F36B]" aria-hidden="true" />
              {sw ? 'Afrika Mashariki' : 'East Africa'}
              <span aria-hidden="true">·</span>
              {sw ? 'Kiingereza / Kiswahili' : 'English / Kiswahili'}
            </p>
          </div>

          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title} className="min-w-0">
              <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-white">
                {col.title}
              </h3>
              <ul className="mt-3">
                {col.links.map((link) => (
                  <li key={`${link.href}-${link.label}`}>
                    <Link href={link.href} className={linkCls}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/10 pt-5 text-sm text-white/50">
          <p>
            © {new Date().getFullYear()} SpaceCadet.{' '}
            {sw ? 'Haki zote zimehifadhiwe.' : 'All rights reserved.'}
          </p>
          <p className="text-white/40">
            {sw
              ? 'Bei huonyeshwa na sarafu yake na kipimo chake kila wakati.'
              : 'Prices always show their currency and unit.'}
          </p>
          <p className="sm:ml-auto">
            {sw ? 'Inayofanya kazi Afrika Mashariki.' : 'Serving East Africa.'}
          </p>
        </div>
      </div>
    </footer>
  );
}
