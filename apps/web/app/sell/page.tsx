/** Seller entry: explains the two transaction models honestly, then
 *  routes into the guided listing flow. */
import Link from 'next/link';
import { IconCalendar, IconCheck, IconTag } from '../../components/icons';

export default function SellLandingPage() {
  return (
    <div className="space-y-10">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold text-sc-brand-forest">For sellers</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-sc-neutral-900 sm:text-4xl">
          Sell or rent it out on SpaceCadet
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-sc-neutral-600">
          One listing reaches web and Android buyers. How the deal happens depends on the asset:
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="sc-card p-6 sm:p-7">
          <span className="sc-badge sc-badge-book">Book online</span>
          <span className="mt-4 flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success" aria-hidden="true">
            <IconCalendar size={21} />
          </span>
          <h2 className="mt-3.5 font-display text-xl font-bold text-sc-neutral-900">Managed booking for stays and approved hires</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-sc-neutral-600">
            Set availability and nightly/daily rates. Customers place a 30-minute hold, pay through
            the provider checkout, and the booking confirms only on a verified payment event.
            You keep control of calendars; double-bookings are prevented by the database.
          </p>
          <ul className="mt-4 space-y-2 text-[15px] text-sc-neutral-700">
            {[
              'Automatic hold expiry and cancellation policies',
              'Itemized fees and deposits, never folded into the headline price',
              'Reviews only after completed stays',
            ].map((item) => (
              <li key={item} className="flex gap-2.5">
                <IconCheck size={17} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sc-card p-6 sm:p-7">
          <span className="sc-badge sc-badge-offer">Make an offer</span>
          <span className="mt-4 flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest" aria-hidden="true">
            <IconTag size={21} />
          </span>
          <h2 className="mt-3.5 font-display text-xl font-bold text-sc-neutral-900">Enquiries and deals for land, property and sales</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-sc-neutral-600">
            Buyers enquire, request viewings and submit offers in-app. Accepted terms become a deal
            record with a full negotiation trail. SpaceCadet never holds purchase money and never
            claims a deal is legally complete. Conveyancing stays with your professionals.
          </p>
          <ul className="mt-4 space-y-2 text-[15px] text-sc-neutral-700">
            {[
              'Private document review with precise status labels',
              'Viewing scheduling and due-diligence milestones',
              '“Reported completed” tracking for reviews & analytics',
            ].map((item) => (
              <li key={item} className="flex gap-2.5">
                <IconCheck size={17} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="sc-card flex flex-wrap items-center gap-5 bg-sc-neutral-50 p-6 sm:p-7">
        <div className="min-w-64 flex-1">
          <h2 className="font-display text-xl font-bold text-sc-neutral-900">Ready when you are</h2>
          <p className="mt-1.5 max-w-lg text-[15px] leading-relaxed text-sc-neutral-600">
            Create a draft in minutes. Listings go through a quick accuracy review before publishing.
            that’s what keeps SpaceCadet trustworthy.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/sell/new" className="sc-btn-primary">Create a listing</Link>
          <Link href="/seller" className="sc-btn-ghost">Seller dashboard</Link>
        </div>
      </div>
    </div>
  );
}
