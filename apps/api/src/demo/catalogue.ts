/**
 * Professional demo catalogue (replaces the original 5 placeholder listings).
 *
 * One publication-ready listing per showcase asset, across every category,
 * each with 5 professional photos (apps/web/public/catalogue/<category>/<slug>/).
 * Listing-creation code lives in demo.controller.ts (PRO_LISTINGS below is the
 * data). Idempotency: a listing is recognised by its stable slug prefix, so
 * re-seeding never duplicates; the old demo listings are archived by the
 * controller so only this catalogue is ever published from demo data.
 */
import type { AssetType } from '@spacecadet/database';

export interface CatalogueListing {
  /** Stable slug prefix — also the /catalogue/<category>/<slug> image folder. */
  slug: string;
  title: string;
  description: string;
  categorySlug: string;
  type: AssetType;
  /** TZS minor units (amountMinor). */
  amountMinor: string;
  priceUnit: 'per_night' | 'per_month' | 'total' | 'per_day' | 'per_acre';
  transactionMode: 'managed_booking' | 'enquiry_only' | 'offer_and_deal';
  localitySlug: string;
  latitude: number;
  longitude: number;
  details: Record<string, unknown>;
  negotiationEnabled?: boolean;
  feesMinor?: string;
  depositMinor?: string;
  /** Photo filenames under /catalogue/<category>/<slug>/ (5 per listing). */
  images: string[];
}

const img = (category: string, slug: string): string[] =>
  [
    `/catalogue/${category}/${slug}/01-cover.jpg`,
    `/catalogue/${category}/${slug}/02.jpg`,
    `/catalogue/${category}/${slug}/03.jpg`,
    `/catalogue/${category}/${slug}/04.jpg`,
    `/catalogue/${category}/${slug}/05.jpg`,
  ];

export const PRO_LISTINGS: CatalogueListing[] = [
  {
    slug: 'lake-view-executive-apartment',
    title: 'Lake-View Executive Apartment — Rock City, Mwanza',
    description:
      'Tastefully furnished two-bedroom serviced apartment overlooking Lake Victoria. Open-plan lounge with a fully equipped kitchen, ensuite master bedroom, fast Wi-Fi, daily housekeeping and 24-hour security. Five minutes to Rock City Mall and Mwanza Airport road — ideal for executives, consultants and families.',
    categorySlug: 'stays',
    type: 'accommodation_unit',
    amountMinor: '18000000', // TZS 180,000 / night
    priceUnit: 'per_night',
    transactionMode: 'managed_booking',
    localitySlug: 'rock-city',
    latitude: -2.4831,
    longitude: 32.8833,
    details: {
      unitKind: 'serviced_apartment',
      guestCapacity: 4,
      bedrooms: 2,
      beds: 3,
      bathrooms: 2,
      ensuiteBathrooms: 1,
      kitchenAccess: 'full_kitchen',
      amenities: ['wifi', 'parking', 'backup_power', 'kitchen', 'housekeeping', 'lake_view', 'security_24h'],
      floorAreaSqm: 95,
      furnished: 'furnished',
      hasParking: true,
      parkingSpaces: 1,
      condition: 'renovated',
    },
    feesMinor: '500000', // TZS 5,000 service fee / night (itemised, not hidden)
    depositMinor: '20000000', // TZS 200,000 refundable deposit
    images: img('stays', 'lake-view-executive-apartment'),
  },
  {
    slug: 'rock-city-boutique-guesthouse',
    title: 'Rock City Boutique Guesthouse — Garden Suites & Breakfast',
    description:
      'A calm boutique guesthouse in leafy Rock City with five individually styled suites around a tropical garden and plunge pool. Continental breakfast included, airport transfers on request, and a dedicated host on site. Perfect for couples, small teams and weekend escapes from Mwanza.',
    categorySlug: 'stays',
    type: 'accommodation_unit',
    amountMinor: '12000000', // TZS 120,000 / night
    priceUnit: 'per_night',
    transactionMode: 'managed_booking',
    localitySlug: 'rock-city',
    latitude: -2.486,
    longitude: 32.887,
    details: {
      unitKind: 'guesthouse_unit',
      guestCapacity: 6,
      bedrooms: 3,
      beds: 4,
      bathrooms: 3,
      ensuiteBathrooms: 2,
      kitchenAccess: 'shared_kitchen',
      amenities: ['garden', 'parking', 'breakfast', 'pool', 'wifi', 'airport_transfer'],
      furnished: 'furnished',
      hasParking: true,
      parkingSpaces: 4,
      condition: 'good',
    },
    feesMinor: '500000',
    depositMinor: '15000000',
    images: img('stays', 'rock-city-boutique-guesthouse'),
  },
  {
    slug: 'kitangiri-family-home',
    title: 'Kitangiri Family Home — 3 Bed, Fenced Garden, Borehole',
    description:
      'Spacious three-bedroom family home on a mature fenced plot in Kitangiri. Large lounge and dining opening onto a private terrace, fitted kitchen with pantry, master ensuite, staff quarters and borehole water. Quiet cul-de-sac, tarmac access, available for long-term tenancy from 1 January.',
    categorySlug: 'residential-property',
    type: 'property',
    amountMinor: '180000000', // TZS 1,800,000 / month
    priceUnit: 'per_month',
    transactionMode: 'enquiry_only',
    localitySlug: 'kitangiri',
    latitude: -2.56,
    longitude: 32.86,
    details: {
      propertyKind: 'house',
      bedrooms: 3,
      bathrooms: 2,
      toilets: 3,
      kitchens: 1,
      floors: 1,
      plotAreaSqm: 900,
      floorAreaSqm: 180,
      furnished: 'unfurnished',
      hasParking: true,
      parkingSpaces: 2,
      servantQuarter: true,
      fittedKitchen: true,
      amenities: ['borehole_water', 'fenced_plot', 'terrace', 'staff_quarters'],
      condition: 'good',
      availableFrom: '2026-01-01',
    },
    images: img('residential-property', 'kitangiri-family-home'),
  },
  {
    slug: 'nyamagana-modern-flat',
    title: 'Nyamagana Modern Flat — Furnished, City Centre Living',
    description:
      'Smart two-bedroom apartment in the heart of Nyamagana — walk to banks, cafés and Nyerere Road. Open-plan living, fitted kitchen, both bedrooms ensuite, lift access and secure basement parking. Offered fully furnished for professionals who want city convenience without the commute.',
    categorySlug: 'residential-property',
    type: 'property',
    amountMinor: '150000000', // TZS 1,500,000 / month
    priceUnit: 'per_month',
    transactionMode: 'enquiry_only',
    localitySlug: 'mwanza-city-centre',
    latitude: -2.514,
    longitude: 32.904,
    details: {
      propertyKind: 'apartment',
      bedrooms: 2,
      bathrooms: 2,
      toilets: 2,
      kitchens: 1,
      floors: 3,
      floorAreaSqm: 92,
      furnished: 'furnished',
      hasParking: true,
      parkingSpaces: 1,
      fittedKitchen: true,
      balconyOrTerrace: true,
      amenities: ['lift', 'secure_parking', 'backup_power', 'balcony'],
      condition: 'renovated',
    },
    images: img('residential-property', 'nyamagana-modern-flat'),
  },
  {
    slug: 'city-centre-office-suite',
    title: 'City Centre Office Suite — 120 m², Ready to Occupy',
    description:
      'Professional 120 m² office suite on the third floor in Mwanza city centre: two partitioned offices, a meeting room seating eight, reception and kitchenette. Fibre internet, backup generator, dedicated parking bays and building security. Ideal for agencies, NGOs and growing firms.',
    categorySlug: 'commercial-property',
    type: 'property',
    amountMinor: '250000000', // TZS 2,500,000 / month
    priceUnit: 'per_month',
    transactionMode: 'enquiry_only',
    localitySlug: 'mwanza-city-centre',
    latitude: -2.517,
    longitude: 32.902,
    details: {
      propertyKind: 'office',
      floorAreaSqm: 120,
      bathrooms: 2,
      toilets: 2,
      kitchens: 1,
      floors: 3,
      furnished: 'partially_furnished',
      hasParking: true,
      parkingSpaces: 3,
      amenities: ['fibre_internet', 'generator', 'meeting_room', 'reception', 'security'],
      condition: 'good',
    },
    images: img('commercial-property', 'city-centre-office-suite'),
  },
  {
    slug: 'igoma-residential-plot',
    title: 'Igoma Residential Plot — 800 m², Titled & Ready to Build',
    description:
      'Level, dry 800 m² residential plot in Igoma with tarmac road frontage, water and electricity at the boundary. Search copy and survey plan available on viewing; seller is open to reasonable offers. Suitable for a family home or phased development.',
    categorySlug: 'land',
    type: 'land_parcel',
    amountMinor: '4500000000', // TZS 45,000,000 total
    priceUnit: 'total',
    transactionMode: 'offer_and_deal',
    localitySlug: 'igoma',
    latitude: -2.545,
    longitude: 32.925,
    details: {
      landUseClaim: 'Residential',
      landType: 'residential',
      areaValue: 800,
      areaUnit: 'sqm',
      areaSqmNormalized: 800,
      hasRoadAccess: 'tarmac_frontage',
      hasElectricity: 'nearby',
      hasWater: 'nearby',
      fenced: false,
      titled: 'right_of_occupancy',
      evidenceState: 'unreviewed',
      documentationNotes: 'Survey plan and search copy available on viewing. Evidence state reflects seller claim until reviewed by SpaceCadet.',
      terrainNotes: 'Level and dry, no seasonal flooding observed.',
    },
    negotiationEnabled: true,
    images: img('land', 'igoma-residential-plot'),
  },
  {
    slug: 'kirumba-ac-acreage',
    title: 'Kirumba Agricultural Acreage — 5 Acres, Main Road Frontage',
    description:
      'Productive five-acre parcel a short drive from Mwanza with black-cotton soil, a seasonal stream and direct main-road frontage. Currently under mixed cultivation; suitable for crops, poultry or a smallholder livestock project. Title documents available for serious buyers.',
    categorySlug: 'land',
    type: 'land_parcel',
    amountMinor: '2800000000', // TZS 28,000,000 per acre
    priceUnit: 'per_acre',
    transactionMode: 'offer_and_deal',
    localitySlug: 'igoma',
    latitude: -2.56,
    longitude: 32.94,
    details: {
      landUseClaim: 'Agricultural',
      landType: 'agricultural',
      areaValue: 5,
      areaUnit: 'acre',
      areaSqmNormalized: 20234,
      hasRoadAccess: 'main_road_frontage',
      hasElectricity: 'nearby',
      hasWater: 'nearby',
      fenced: false,
      titled: 'right_of_occupancy',
      evidenceState: 'unreviewed',
      intendedUse: 'Mixed crop and livestock farming',
      terrainNotes: 'Gently undulating; seasonal stream along the southern boundary.',
    },
    negotiationEnabled: true,
    images: img('land', 'kirumba-ac-acreage'),
  },
  {
    slug: 'toyota-rav4-2019',
    title: 'Toyota RAV4 2019 — Daily Hire, Self-Drive or Chauffeur',
    description:
      'Immaculate 2019 Toyota RAV4 (SUV, automatic) with full insurance and the option of an experienced chauffeur. Recent service, spotless interior and cold A/C. Perfect for business trips, weddings and upcountry travel across the Mwanza region. Airport pickup available.',
    categorySlug: 'vehicles',
    type: 'vehicle',
    amountMinor: '15000000', // TZS 150,000 / day
    priceUnit: 'per_day',
    transactionMode: 'managed_booking',
    localitySlug: 'mwanza-city-centre',
    latitude: -2.5164,
    longitude: 32.9017,
    details: {
      make: 'Toyota',
      model: 'RAV4',
      year: 2019,
      bodyType: 'SUV',
      vehicleCategory: 'suv',
      mileageKm: 98000,
      transmission: 'automatic',
      fuelEnergy: 'petrol',
      passengerCapacity: 5,
      seatingCapacity: 5,
      engineCapacityCc: 1980,
      drivetrain: 'awd',
      colour: 'Pearl White',
      condition: 'excellent',
      registrationStatus: 'registered',
      insuranceStatus: 'comprehensive',
      rentalAvailability: 'daily_weekly_monthly',
      driverOptions: 'either',
      features: ['air_conditioning', 'bluetooth', 'reverse_camera', 'cruise_control'],
      serviceHistoryNotes: 'Full dealer service history; serviced within the last 3 months.',
    },
    feesMinor: '500000',
    depositMinor: '50000000', // TZS 500,000 refundable deposit
    images: img('vehicles', 'toyota-rav4-2019'),
  },
  {
    slug: 'land-cruiser-prado',
    title: 'Land Cruiser Prado TX-L — 4×4 Safari & Upcountry Hire',
    description:
      'Commanding Prado TX-L diesel 4×4 ready for Serengeti safaris, site visits and family road trips. Seven seats, roof rack, long-range comfort and a professional driver-guide on request. Weekly and monthly rates available for NGOs and corporate teams.',
    categorySlug: 'vehicles',
    type: 'vehicle',
    amountMinor: '35000000', // TZS 350,000 / day
    priceUnit: 'per_day',
    transactionMode: 'managed_booking',
    localitySlug: 'mwanza-city-centre',
    latitude: -2.512,
    longitude: 32.908,
    details: {
      make: 'Toyota',
      model: 'Land Cruiser Prado',
      trim: 'TX-L',
      year: 2018,
      bodyType: 'SUV',
      vehicleCategory: 'suv',
      mileageKm: 142000,
      transmission: 'automatic',
      fuelEnergy: 'diesel',
      passengerCapacity: 7,
      seatingCapacity: 7,
      engineCapacityCc: 2800,
      drivetrain: '4wd',
      colour: 'Silver',
      condition: 'very_good',
      registrationStatus: 'registered',
      insuranceStatus: 'comprehensive',
      rentalAvailability: 'daily_weekly_monthly',
      driverOptions: 'either',
      features: ['roof_rack', 'air_conditioning', 'tow_bar', 'fridge'],
      serviceHistoryNotes: 'Serviced every 10,000 km; safari-prepared and inspected.',
    },
    feesMinor: '1000000',
    depositMinor: '100000000', // TZS 1,000,000 refundable deposit
    images: img('vehicles', 'land-cruiser-prado'),
  },
  {
    slug: 'jcb-3cx-backhoe',
    title: 'JCB 3CX Backhoe Loader — With Operator, Mwanza Region',
    description:
      'Versatile JCB 3CX backhoe with experienced operator for excavation, loading, trenching and site levelling. Well maintained, fuel and delivery arranged within Mwanza region; weekly and monthly hire welcomed. Site assessment available before mobilisation.',
    categorySlug: 'equipment',
    type: 'equipment',
    amountMinor: '45000000', // TZS 450,000 / day
    priceUnit: 'per_day',
    transactionMode: 'managed_booking',
    localitySlug: 'igoma',
    latitude: -2.55,
    longitude: 32.93,
    details: {
      equipmentKind: 'backhoe_loader',
      make: 'JCB',
      model: '3CX',
      year: 2019,
      condition: 'good',
      requiresOperator: 'operator_included',
      fuelType: 'diesel',
      capacityNotes: '1 m³ loader bucket, 0.1 m³ backhoe; breaker lines fitted.',
      deliveryOptions: ['site_delivery', 'standard_delivery'],
      safetyRequirements: 'Client to provide secure parking/overnight storage on site.',
      rentalOrSaleTerms: 'Day rate includes 8 operating hours; fuel at cost or client-supplied.',
      availabilityNotes: 'Available from this week; mobilises within 24 hours in Mwanza.',
    },
    feesMinor: '1000000',
    depositMinor: '50000000',
    images: img('equipment', 'jcb-3cx-backhoe'),
  },
  {
    slug: 'kubota-tractor-m7060',
    title: 'Kubota M7060 Tractor — Ploughing & Farm Work, With Driver',
    description:
      'Reliable 71 hp Kubota M7060 utility tractor supplied with driver and implements (mouldboard plough, disc harrow, trailer). Ideal for primary tillage, planting support and haulage around Mwanza. Acreage-based rates negotiable for larger blocks.',
    categorySlug: 'equipment',
    type: 'equipment',
    amountMinor: '28000000', // TZS 280,000 / day
    priceUnit: 'per_day',
    transactionMode: 'managed_booking',
    localitySlug: 'nyasaka',
    latitude: -2.575,
    longitude: 32.9,
    details: {
      equipmentKind: 'tractor',
      make: 'Kubota',
      model: 'M7060',
      year: 2021,
      condition: 'very_good',
      requiresOperator: 'operator_included',
      fuelType: 'diesel',
      capacityNotes: '71 hp; implements: plough, disc harrow, 3-tonne trailer.',
      deliveryOptions: ['site_delivery'],
      safetyRequirements: 'Operator provided; client ensures field access for transporter.',
      rentalOrSaleTerms: 'Day rate includes driver and fuel; acreage rates on request.',
      availabilityNotes: 'Bookings taken for the planting season now.',
    },
    feesMinor: '500000',
    depositMinor: '30000000',
    images: img('equipment', 'kubota-tractor-m7060'),
  },
];

/** Slugs of the retired placeholder demo (archived on every seed run). */
export const LEGACY_DEMO_SLUG_PREFIXES = [
  'sunny-serviced-apartment',
  'family-guesthouse',
  'residential-plot',
  'toyota-rav4-2019-daily',
  'three-bed-house',
] as const;
