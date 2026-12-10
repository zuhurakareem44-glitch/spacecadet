/** Seller entry (Directive §4.2): explains the two transaction models honestly. */
import Link from 'next/link';

export default function SellLandingPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0b2a4a]">Sell or rent it out on SpaceCadet</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          One listing reaches web and Android buyers. How the deal happens depends on the asset:
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="sc-card p-6">
          <span className="sc-badge sc-badge-book">Book online</span>
          <h2 className="mt-3 font-semibold text-[#0b2a4a]">Managed booking — stays & approved hires</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Set availability and nightly/daily rates. Customers place a 30-minute hold, pay through
            the provider checkout, and the booking confirms only on a verified payment event.
            You keep control of calendars; double-bookings are prevented by the database.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Automatic hold expiry and cancellation policies</li>
            <li>Itemized fees and deposits — never folded into the headline price</li>
            <li>Reviews only after completed stays</li>
          </ul>
        </div>
        <div className="sc-card p-6">
          <span className="sc-badge sc-badge-offer">Make an offer</span>
          <h2 className="mt-3 font-semibold text-[#0b2a4a]">Enquiry & deals — land, property, sales</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Buyers enquire, request viewings and submit offers in-app. Accepted terms become a deal
            record with a full negotiation trail. SpaceCadet never holds purchase money and never
            claims a deal is legally complete — conveyancing stays with your professionals.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Private document review with precise status labels</li>
            <li>Viewing scheduling and due-diligence milestones</li>
            <li>“Reported completed” tracking for reviews &amp; analytics</li>
          </ul>
        </div>
      </div>

      <div className="sc-card flex flex-wrap items-center gap-4 bg-[#f6f1e7] p-6">
        <div className="min-w-64 flex-1">
          <h2 className="font-semibold text-[#0b2a4a]">Ready when you are</h2>
          <p className="mt-1 text-sm text-slate-600">
            Create a draft in minutes. Listings go through a quick accuracy review before publishing —
            that’s what keeps SpaceCadet trustworthy.
          </p>
        </div>
        <Link href="/sell/new" className="sc-btn-primary">Create a listing</Link>
        <Link href="/seller" className="sc-btn-ghost">Seller dashboard</Link>
      </div>
    </div>
  );
}
