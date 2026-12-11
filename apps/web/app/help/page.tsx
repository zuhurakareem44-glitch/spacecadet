/**
 * Help centre (footer Support destination). Every section is anchored so
 * footer links land on the right topic. Content describes only behaviour
 * the product actually implements today; sections still pending legal
 * review say so plainly instead of pretending to exist.
 */
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { IconShield, IconTag, IconCalendar } from '../../components/icons';
import { getLocale } from '../../lib/i18n';

export const metadata: Metadata = {
  title: 'Help centre',
  description: 'How SpaceCadet works, safety and trust, and answers to common questions.',
};

export default async function HelpPage() {
  const locale = getLocale((await headers()).get('cookie'));
  const sw = locale === 'sw';

  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <div>
        <p className="text-sm font-semibold text-sc-brand-forest">
          {sw ? 'Msaada' : 'Support'}
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-sc-neutral-900 sm:text-4xl">
          {sw ? 'Kituo cha msaada' : 'Help centre'}
        </h1>
        <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-sc-neutral-600">
          {sw
            ? 'Jinsi SpaceCadet inavyofanya kazi, usalama, na majibu ya maswali ya kawaida.'
            : 'How SpaceCadet works, staying safe, and answers to the questions we hear most.'}
        </p>
      </div>

      <section id="about" aria-labelledby="about-heading" className="scroll-mt-28">
        <h2 id="about-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Kuhusu SpaceCadet' : 'About SpaceCadet'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? 'SpaceCadet ni soko la mali la Afrika Mashariki. Watu wanaweza kutafuta malazi, nyumba, ardhi, magari na vifaa, na kuwasiliana na wauzaji kupitia jukwaa lenyewe.'
              : 'SpaceCadet is East Africa’s asset marketplace. People browse stays, homes, land, vehicles and equipment, then contact sellers through the platform itself so the conversation stays on record.'}
          </p>
          <p>
            {sw
              ? 'Bei huonyeshwa na sarafu yake na kipimo chake, kwa mfano kwa usiku, kwa mwezi, au bei ya jumla. Ada na amana huorodheshwa tofauti na bei kuu.'
              : 'Every price carries its currency and unit, for example per night, per month, or the total. Fees and deposits are listed separately from the headline price.'}
          </p>
        </div>
      </section>

      <section id="safety" aria-labelledby="safety-heading" className="scroll-mt-28">
        <h2 id="safety-heading" className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          <span className="flex h-9 w-9 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info" aria-hidden="true">
            <IconShield size={18} />
          </span>
          {sw ? 'Usalama na uaminifu' : 'Safety and trust'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? 'Beji za uthibitisho husema kilichokaguliwa hasa. Uthibitisho wa utambulisho hauthibitishi umiliki wa mali, na hati zilizokaguliwa si uthibitisho wa umiliki halali wa ardhi.'
              : 'Verification badges say exactly what was checked. Identity verification does not prove ownership of an asset, and reviewed documents are not proof of legal land ownership.'}
          </p>
          <p>
            {sw
              ? 'Kaa ndani ya jukwaa kwa maswali, kutembelewa na ofa. Ripoti tangazo lolote linaloshukiwa kwa kutumia kitufe cha Ripoti kwenye ukurasa wake, na timu yetu itakagua.'
              : 'Keep enquiries, viewings and offers inside SpaceCadet so there is a record. Report any listing that looks wrong with the Report button on its page and our team will review it.'}
          </p>
          <p>
            {sw
              ? 'SpaceCadet haishiki pesa za ununuzi wa ardhi au nyumba, na kamwe haitangazi muamala kuwa umekamilika kisheria. Kukamilisha uhamisho wa umiliki ni kazi ya wataalamu wako.'
              : 'SpaceCadet never holds purchase money for land or property, and never presents a deal as legally complete. Completing a transfer stays with your own professionals.'}
          </p>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-28">
        <h2 id="faq-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Maswali yanayoulizwa mara kwa mara' : 'Frequently asked questions'}
        </h2>
        <dl className="mt-4 space-y-4">
          {[
            {
              q: sw ? 'Je, ninahitaji akaunti kuvinjari?' : 'Do I need an account to browse?',
              a: sw
                ? 'Hapana. Kuvinjari hadharani hakuhitaji ingia. Akaunti inahitajika unapotuma swali, kuweka nafasi, kuhifadhi tangazo, au kuorodhesha mali.'
                : 'No. Public browsing needs no sign-in. An account is required when you send an enquiry, place a booking hold, save a listing, or list an asset.',
            },
            {
              q: sw ? 'Je, naweza kuorodhesha bila shirika?' : 'Can I list without an organization?',
              a: sw
                ? 'Ndiyo. Kila akaunti ina wasifu wa kibinafsi, na unaweza kuorodhesha kama wewe mwenyewe. Ongeza shirika wakati mali ya biashara inapohusika.'
                : 'Yes. Every account has a personal party, and you can list as yourself. Add an organization when a business asset is involved, and choose it at listing time.',
            },
            {
              q: sw ? 'Malazi na kukodisha hufanyaje kazi?' : 'How do bookings work?',
              a: sw
                ? 'Malazi na magari yaliyoidhinishwa huunda nafasi ya muda wa dakika 30, kisha kuthibitishwa tu baada ya malipo yaliyothibitishwa. Nafasi huisha zenyewe, kwa hiyo hakuna kuweka nafasi mara mbili.'
                : 'Approved stays and vehicle hires place a 30 minute hold, then confirm only after a verified payment. Holds expire on their own, so double bookings cannot happen.',
            },
            {
              q: sw ? 'Bei za usiku na za mwezi huchanganywaje?' : 'Are nightly and monthly prices mixed?',
              a: sw
                ? 'Kamwe. Kila bei huonyesha kipimo chake, na vichungi vinaweza kutenga bei za kupangisha kwa usiku, siku, mwezi au jumla.'
                : 'Never. Every price shows its unit, and the filters can separate nightly, daily, monthly and total prices.',
            },
          ].map((item) => (
            <div key={item.q} className="sc-card p-5">
              <dt className="font-semibold text-sc-neutral-900">{item.q}</dt>
              <dd className="mt-1.5 text-[15px] leading-relaxed text-sc-neutral-700">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="contact" aria-labelledby="contact-heading" className="scroll-mt-28">
        <h2 id="contact-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Wasiliana nasi' : 'Contact us'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? 'Kwa maswali kuhusu tangazo mahususi, tumia fomu ya swali kwenye ukurasa wake. Timu ya usaidizi hujibu kupitia SpaceCadet Yangu.'
              : 'For questions about a specific listing, use the enquiry form on its page. Support replies appear in My SpaceCadet.'}
          </p>
          <p>
            {sw
              ? 'Kwa maswala ya dharura ya usalama, ripoti tangazo hilo kwanza. Ripoti hufikia timu ya usimamizi mara moja.'
              : 'For urgent safety concerns, report the listing first. Reports reach the moderation team immediately.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/listings" className="sc-btn-primary">
              {sw ? 'Vinjari matangazo' : 'Browse listings'}
            </Link>
            <Link href="/space" className="sc-btn-ghost">
              {sw ? 'SpaceCadet Yangu' : 'My SpaceCadet'}
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sc-card flex items-start gap-3.5 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success" aria-hidden="true">
            <IconCalendar size={19} />
          </span>
          <div>
            <h3 className="font-semibold text-sc-neutral-900">
              {sw ? 'Malazi na kukodisha' : 'Stays and hires'}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-sc-neutral-600">
              {sw
                ? 'Nafasi za dakika 30, kuthibitishwa baada ya malipo yaliyothibitishwa.'
                : '30 minute holds, confirmed only after verified payment.'}
            </p>
          </div>
        </div>
        <div className="sc-card flex items-start gap-3.5 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest" aria-hidden="true">
            <IconTag size={19} />
          </span>
          <div>
            <h3 className="font-semibold text-sc-neutral-900">
              {sw ? 'Maswali na ofa' : 'Enquiries and offers'}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-sc-neutral-600">
              {sw
                ? 'Ardhi, nyumba na mauzo hupitia mazungumzo yaliyorekodiwa ndani ya jukwaa.'
                : 'Land, homes and sales run through recorded in-app conversations.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
