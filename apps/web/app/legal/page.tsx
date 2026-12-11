/**
 * Legal pages (footer Legal destination): Terms of Service, Privacy
 * Policy, and Cookies. These sections describe the rules the product
 * actually enforces today — accounts, listing accuracy, on-platform
 * messaging conduct, booking holds, the no-custody payment model,
 * data handling, and the essential cookies in use. Formal launch
 * terms remain pending counsel review (ADR-010); nothing here invents
 * a company registration, jurisdiction clause, or clause the product
 * does not implement.
 */
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { IconShield } from '../../components/icons';
import { getLocale } from '../../lib/i18n';

export const metadata: Metadata = {
  title: 'Legal',
  description: 'SpaceCadet terms, privacy and cookie information.',
};

const UPDATED_EN = 'Last updated: 11 December 2026';
const UPDATED_SW = 'Imesasishwa mwisho: 11 Desemba 2026';

export default async function LegalPage() {
  const locale = getLocale((await headers()).get('cookie'));
  const sw = locale === 'sw';

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <p className="text-sm font-semibold text-sc-brand-forest">
          {sw ? 'Kisheria' : 'Legal'}
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-sc-neutral-900 sm:text-4xl">
          {sw ? 'Masharti, faragha na vidakuzi' : 'Terms, privacy and cookies'}
        </h1>
        <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-sc-neutral-600">
          {sw
            ? 'Kanuni kamili ambazo bidhaa hutekeleza leo: akaunti, matangazo, ujumbe, nafasi za kuweka, malipo na data yako. Masharti ya kuzinduliwa rasmi bado yanakaguliwa na mwanasheria (ADR-010) kabla ya uzinduzi rasmi.'
            : 'The complete rules the product enforces today: accounts, listings, messaging, bookings, payments and your data. Formal launch terms are still being reviewed by counsel (ADR-010) before the formal launch.'}
        </p>
        <p className="mt-2 text-sm text-sc-neutral-500">{sw ? UPDATED_SW : UPDATED_EN}</p>
      </div>

      <section id="terms" aria-labelledby="terms-heading" className="scroll-mt-28">
        <h2 id="terms-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Masharti ya huduma' : 'Terms of service'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? '1. Akaunti. Lazima utoe jina halisi na barua pepe inayofanya kazi, uhimidi nenosiri lako, na uwe umri wa miaka 18 au zaidi. Akaunti moja kwa kila mtu. Unaweza kufuta akaunti yako muda wowote kwenye Mipangilio; kufuta huiweka haiwezi kutumika tena na barua pepe iliyofutwa haiwezi kusajiliwa tena.'
              : '1. Accounts. You must give a real name and a working email, keep your password secret, and be 18 or older. One account per person. You may delete your account at any time in Settings; deletion disables the account permanently and the deleted email cannot be re-registered.'}
          </p>
          <p>
            {sw
              ? '2. Matangazo na bei. Tangazo lazima lieleeze mali kwa usahihi. Bei huonyeshwa na sarafu yake na kipimo chake kila wakati, na ada, amana au gharama za ziada huorodheshwa tofauti na bei kuu. Muuzaji lazima awe na mamlaka ya kuorodhesha mali anayotangaza; SpaceCadet inaweza kusimamisha au kuficha tangazo lisilo sahihi au lisilo na mamlaka.'
              : '2. Listings and prices. A listing must describe the asset accurately. Prices always show their currency and unit, and fees, deposits or extra charges are listed separately from the headline price. The seller must have authority to list the asset they advertise; SpaceCadet may pause or hide a listing that is inaccurate or unauthorized.'}
          </p>
          <p>
            {sw
              ? '3. Maswali na ujumbe. Maswali, maoni na ujumbe hubaki kwenye jukwaa na hurekodiwa ili pande zote zilindwe. Usiwatumie watu ujumbe wa udhalilishaji, wa ulaghai, au wa kuwashinikiza kulipa nje ya jukwaa kwa nafasi za kuweka zilizosimamiwa. Unaweza kuripoti ujumbe wowote; timu ya usimamizi huukagua. Unaweza pia kuzuia mshiriki na kunyamazisha mazungumzo.'
              : '3. Enquiries and messaging. Enquiries, offers and messages stay on-platform and are recorded so both sides stay protected. Do not send harassing, fraudulent, or pressure-to-pay-off-platform messages for managed bookings. You may report any message for moderation review, block a participant, or mute a conversation.'}
          </p>
          <p>
            {sw
              ? '4. Nafasi za kuweka (booking). Nafasi za kuweka mtandaoni huwekwa kwa dakika 30. Nafasi huisha kiotomatiki bila malipo yaliyothibitishwa, na huthibitishwa tu baada ya malipo yaliyothibitishwa na mtoa huduma wa malipo. Bei ya nafasi huhifadhiwa wakati nafasi inapowekwa; kubadilisha bei baadaye hakubadilishi nafasi iliyopo.'
              : '4. Bookings. Online booking holds last 30 minutes. A hold expires automatically without a verified payment and confirms only after verified payment through the payment provider. The price is snapshotted when the hold is placed; later price edits never change an existing booking.'}
          </p>
          <p>
            {sw
              ? '5. Malipo na bila kuhifadhi pesa. SpaceCadet haishiki pesa za ununuzi, haifanyi kazi kama pochi au escrow, na kamwe haidai kuhamisha umiliki kisheria. Malipo hushughulikiwa na mtoa huduma wa malipo aliyeidhinishwa, na marejesho (refund) huhusisha kiasi kilicholipwa halisi tu na hufuatwa kupitia mtoa huduma. Miamala ya makubaliano hurekodiwa tu; kukubali makubaliano si ushahidi wa malipo wala wa uhamisho wa umiliki.'
              : '5. Payments and no custody. SpaceCadet never holds purchase money, does not operate as a wallet or escrow, and never claims a legal transfer has happened. Payments are processed by a licensed provider, and refunds are capped at the amount actually charged and follow the provider path. Deals record agreed terms only; accepting a deal is not proof of payment or of ownership transfer.'}
          </p>
          <p>
            {sw
              ? '6. Kutazama na makubaliano. Maombi ya kutazama, ofa na makubaliano hurekodiwa kwenye jukwaa. Kughairi au kubadilisha nafasi, kutazama au makubaliano hufuata sera inayoonyeshwa wakati wa mchakato husika na makubaliano ya pande zote yaliyorekodiwa hapa.'
              : '6. Viewings and deals. Viewing requests, negotiation offers and deals are recorded on-platform. Cancelling or changing a booking, viewing or deal follows the policy shown in that flow and the mutual agreement recorded here.'}
          </p>
          <p>
            {sw
              ? '7. Maudhui yaliyopigwa marufuku. Haikubaliki kuorodhesha mali isiyo halisi, kutumia picha zisizo za mali hiyo, kurudia maudhui yaliyoondolewa, au kutumia jukwaa kwa shughuli haramu. Wasimamizi wanaweza kuficha matangazo, kufunga akaunti, na kuhifadhi kumbukumbu za vitendo hivyo kwa usalama.'
              : '7. Prohibited content. You may not list assets you do not hold, use photos of other assets, re-post removed content, or use the platform for unlawful activity. Moderators may hide listings, suspend accounts, and retain records of those actions for safety.'}
          </p>
          <p>
            {sw
              ? '8. Hakimiliki. Unabakia mmiliki wa maudhui unayopakia na unatupa leseni ya kuonyesha maudhui hayo kwenye tangazo lako na huduma za SpaceCadet zinazohusiana.'
              : '8. Content rights. You keep ownership of what you upload and grant us a licence to display it on your listing and in SpaceCadet services connected to it.'}
          </p>
          <p>
            {sw
              ? '9. Uwajibikaji. SpaceCadet ni jukwaa la taarifa na kurekodi. Thibitisha mali, hati na mamlaka ya muuzaji kwa kujitegemea kabla ya kulipa au kusaini; hatutoi dhamana ya umiliki, ubora au upatikanaji wa mali yoyote iliyoorodheshwa.'
              : '9. Liability. SpaceCadet is an information and record-keeping platform. Verify the asset, its documents and the seller\u2019s authority yourself before paying or signing; we give no warranty of title, quality or availability for any listed asset.'}
          </p>
          <p>
            {sw
              ? '10. Kusimamishwa. SpaceCadet inaweza kusimamisha au kufunga akaunti inayokiuka masharti haya, baada ya notisi pale inapowezekana, na bila kutangulia pale usalama unapohitaji.'
              : '10. Suspension. SpaceCadet may suspend or close accounts that break these terms, with notice where practical, and without notice where safety requires it.'}
          </p>
          <p>
            {sw
              ? '11. Sheria inayotumika. Masharti haya yanasimamiwa na sheria za Jamhuri ya Muungano wa Tanzania. Migogoro itajitahidi kutatuliwa kwa mazungumzo mazuri kwanza, na ikishindikana, mbele ya mahakama yenye mamlaka nchini Tanzania.'
              : '11. Governing law. These terms are governed by the laws of the United Republic of Tanzania. Disputes will first be addressed in good-faith negotiation and, failing that, before the competent courts of Tanzania.'}
          </p>
          <p>
            {sw
              ? '12. Mabadiliko. Tunaweza kusasisha masharti haya; toleo linalotumika ni linaloonyeshwa kwenye ukurasa huu wenye tarehe yake ya kusasishwa. Kuendelea kutumia SpaceCadet baada ya mabadiliko humaanisha unakubali toleo jipya.'
              : '12. Changes. We may update these terms; the version in force is the one shown on this page with its update date. Continuing to use SpaceCadet after a change means you accept the new version.'}
          </p>
        </div>
      </section>

      <section id="privacy" aria-labelledby="privacy-heading" className="scroll-mt-28">
        <h2 id="privacy-heading" className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          <span className="flex h-9 w-9 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info" aria-hidden="true">
            <IconShield size={18} />
          </span>
          {sw ? 'Sera ya faragha' : 'Privacy policy'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? 'Tunachokusanya. Data ya akaunti (jina, barua pepe, nenosiri lililohashishwa, namba ya simu ukitoa), maudhui ya matangazo unayochapisha, maswali na ujumbe unaotuma, nafasi za kuweka na historia ya miamala, na kumbukumbu za ukaguzi za vitendo vya usimamizi na mabadiliko ya bei kwa usalama na uwajibikaji.'
              : 'What we collect. Account data (name, email, hashed password, phone number if you provide one), the listing content you publish, enquiries and messages you send, bookings and transaction history, and audit records of moderation actions and price changes for safety and accountability.'}
          </p>
          <p>
            {sw
              ? 'Tunachotumia. Kuendesha akaunti na matangazo yako, kuunganisha wanunuzi na wauzaji ndani ya jukwaa, kuzuia ulaghai na matumizi mabaya, na kuboresha huduma. Hatuiuzii data yako ya kibinafsi.'
              : 'How we use it. To run your account and listings, connect buyers and sellers inside the platform, prevent fraud and abuse, and improve the service. We do not sell your personal data.'}
          </p>
          <p>
            {sw
              ? 'Tunachoshiriki. Mawasiliano ya muuzaji hushirikiwa tu chini ya sera ya SpaceCadet na idhini. Matambulisho ya usajili na hati za uthibitisho huhifadhiwa kwenye mifumo tofauti ya faragha na hayachapishwi kamwe kwenye tangazo la umma. Data hutumwa kwa watoa huduma wa miundombinu na malipo vinavyohitajika kuendesha huduma, tu kwa kiwango kinachohitajika.'
              : 'What we share. Seller contact details are shared only under SpaceCadet policy and consent. Registration identifiers and verification documents live in separate private systems and are never published on a public listing. Data goes to infrastructure and payment providers only as needed to run the service.'}
          </p>
          <p>
            {sw
              ? 'Uhifadhi na ufutaji. Data ya akaunti huhifadhiwa wakati akaunti iko hai. Unaweza kufuta akaunti yako kwenye Mipangilio; baada ya kufuta, kuingia kunazuiliwa kabisa na barua pepe haiwezi kusajiliwa tena. Kumbukumbu za miamala na ukaguzi zinaweza kubaki kwa muda unaohitajika kisheria na kwa usalama.'
              : 'Retention and deletion. Account data is kept while your account is active. You can delete your account in Settings; after deletion sign-in is permanently blocked and the email cannot be re-registered. Transaction and audit records may be retained as long as legally and operationally required.'}
          </p>
          <p>
            {sw
              ? 'Haki zako. Una haki ya kuona, kurekebisha na kufuta data yako ya kibinafsi, na ya kuomba nakala ya data yako. Wasiliana na timu ya msaada kupitia Kituo cha msaada kufanya hivyo.'
              : 'Your rights. You have the right to access, correct and delete your personal data, and to request a copy of your data. Contact the support team via the Help centre to exercise these rights.'}
          </p>
          <p>
            {sw
              ? 'Usalama. Nenosiri huhashishwa, mawasiliano hulindwa na usimbaji fiche wa usafiri, na upatikanaji wa data nyeti huandikwa kwenye kumbukumbu za ukaguzi.'
              : 'Security. Passwords are hashed, connections are protected with transport encryption, and access to sensitive data is written to audit logs.'}
          </p>
        </div>
      </section>

      <section id="cookies" aria-labelledby="cookies-heading" className="scroll-mt-28">
        <h2 id="cookies-heading" className="font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
          {sw ? 'Vidakuzi' : 'Cookies'}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sc-neutral-700">
          <p>
            {sw
              ? 'SpaceCadet hutumia vidakuzi muhimu pekee kwa sasa. Hakuna vidakuzi vya ufuatiliaji wa matangazo na hauzwi data ya ufuatiliaji kwa mtu yeyote.'
              : 'SpaceCadet currently uses only essential cookies. No advertising trackers are used and no tracking data is sold to anyone.'}
          </p>
          <ul className="list-disc space-y-1.5 pl-6">
            <li>
              {sw
                ? 'Cookie ya lugha (sc-locale): hukumbuka Kiingereza au Kiswahili unachochagua kwa mwaka mmoja.'
                : 'Language cookie (sc-locale): remembers your English or Kiswahili choice for one year.'}
            </li>
            <li>
              {sw
                ? 'Kuingia kwako huhifadhiwa kwenye hifadhi ya kikao cha kivinjari chako (session storage) kwenye kifaa hiki tu, si cookie ya ufuatiliaji.'
                : 'Your sign-in is stored in your browser\u2019s session storage on this device only; it is not a tracking cookie.'}
            </li>
          </ul>
          <p>
            {sw
              ? 'Unaweza kuzima vidakuzi kwenye kivinjari chako. Kufanya hivyo kunaweza kuzuia lugha yako kuhifadhiwa kati ya ziara na kukurudisha kwenye kuingia kila mara.'
              : 'You can disable cookies in your browser settings. Doing so may stop your language choice from being remembered between visits and sign you out more often.'}
          </p>
        </div>
        <div className="mt-5">
          <Link href="/help#safety" className="sc-btn-ghost">
            {sw ? 'Soma usalama na uaminifu' : 'Read safety and trust'}
          </Link>
        </div>
      </section>
    </div>
  );
}
