/**
 * Category-specific listing specifications (polish brief §4).
 *
 * One field catalogue drives three things:
 *   1. the seller form (required vs optional, units, hints, examples),
 *   2. the API payload sent to `POST /organizations/:partyId/assets`
 *      (`details`), and
 *   3. the public spec chips on the listing detail page.
 *
 * Keys are camelCase and map 1:1 onto the typed detail tables in
 * `packages/database/src/schema/assets.ts`. The API re-validates every
 * field server-side; this file is the client mirror, never the authority.
 */

export type FieldKind = 'text' | 'number' | 'select' | 'boolean' | 'tags' | 'textarea';

export interface SpecField {
  /** camelCase key persisted in the asset details table. */
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  unit?: string;
  placeholder?: string;
  hint?: string;
  options?: string[];
  min?: number;
  max?: number;
}

export interface CategorySpec {
  assetType: string;
  defaultMode: string;
  defaultUnit: string;
  fields: SpecField[];
}

const YES_NO_UNKNOWN = ['yes', 'no', 'not_sure'];
const YES_NO = ['yes', 'no'];
const FURNISHED = ['furnished', 'unfurnished', 'partially_furnished'];
const CONDITION = ['excellent', 'good', 'fair', 'needs_work'];
const AMENITIES = [
  'wifi', 'air_conditioning', 'hot_water', 'backup_power', 'parking',
  'garden', 'balcony', 'pool', 'gym', 'washer_dryer', 'workspace',
];
const UTILITIES = ['electricity', 'water', 'sewerage', 'internet', 'gas', 'solar'];
const SECURITY = ['guarded_gate', 'cctv', 'alarm', 'burglar_proofing', 'caretaker'];
const VEHICLE_FEATURES = [
  'air_conditioning', 'reverse_camera', 'parking_sensors', 'cruise_control',
  'sunroof', 'leather_seats', 'bluetooth', 'sat_nav', 'alloy_wheels',
  'roof_rack', 'tow_bar', 'child_seat', 'extra_spare_wheel',
];
const UTILITY_AVAIL = ['on_plot', 'nearby', 'none', 'unknown'];
const TITLE_STATE = ['titled', 'right_of_occupancy', 'customary', 'unclear', 'unknown'];

export const CATEGORY_SPECS: Record<string, CategorySpec> = {
  stays: {
    assetType: 'accommodation_unit',
    defaultMode: 'managed_booking',
    defaultUnit: 'per_night',
    fields: [
      { key: 'unitKind', label: 'Property type', kind: 'select', required: true, options: ['room', 'guesthouse_unit', 'serviced_apartment', 'holiday_home', 'townhouse'] },
      { key: 'guestCapacity', label: 'Guest capacity', kind: 'number', required: true, min: 1, max: 50, placeholder: '2', hint: 'How many guests can sleep here comfortably?' },
      { key: 'bedrooms', label: 'Bedrooms', kind: 'number', min: 0, max: 20, placeholder: '1' },
      { key: 'beds', label: 'Beds', kind: 'number', min: 0, max: 40, placeholder: '2' },
      { key: 'bathrooms', label: 'Bathrooms', kind: 'number', min: 0, max: 20, placeholder: '1' },
      { key: 'toilets', label: 'Toilets', kind: 'number', min: 0, max: 20, placeholder: '1' },
      { key: 'ensuiteBathrooms', label: 'Ensuite bathrooms', kind: 'number', min: 0, max: 20, placeholder: '1', hint: 'Bathrooms attached to a bedroom.' },
      { key: 'kitchenAccess', label: 'Kitchen access', kind: 'select', options: ['full_kitchen', 'kitchenette', 'shared_kitchen', 'none'] },
      { key: 'floorAreaSqm', label: 'Floor area', kind: 'number', unit: 'sqm', min: 0, placeholder: '85' },
      { key: 'furnished', label: 'Furnished', kind: 'select', options: FURNISHED },
      { key: 'petsAllowed', label: 'Pets allowed', kind: 'select', options: YES_NO },
      { key: 'hasParking', label: 'Parking available', kind: 'select', options: YES_NO_UNKNOWN },
      { key: 'parkingSpaces', label: 'Parking spaces', kind: 'number', min: 0, max: 20, placeholder: '1' },
      { key: 'amenities', label: 'Amenities', kind: 'tags', options: AMENITIES },
      { key: 'utilities', label: 'Utilities included', kind: 'tags', options: UTILITIES },
      { key: 'securityFeatures', label: 'Security features', kind: 'tags', options: SECURITY },
      { key: 'condition', label: 'Condition', kind: 'select', options: CONDITION },
      { key: 'minStayNights', label: 'Minimum stay', kind: 'number', unit: 'nights', min: 1, max: 365, placeholder: '1' },
      { key: 'maxStayNights', label: 'Maximum stay', kind: 'number', unit: 'nights', min: 1, max: 365 },
      { key: 'checkInPolicy', label: 'Check-in notes', kind: 'text', placeholder: 'From 2pm, key handover at reception' },
      { key: 'checkOutPolicy', label: 'Check-out notes', kind: 'text', placeholder: 'By 11am' },
      { key: 'houseRules', label: 'House rules', kind: 'textarea', placeholder: 'No smoking indoors. Quiet hours after 10pm.' },
      { key: 'availabilityNotes', label: 'Availability notes', kind: 'textarea', placeholder: 'Available from 1 January. Long stays welcome.' },
      { key: 'additionalChargesNotes', label: 'Extra charges', kind: 'textarea', placeholder: 'Cleaning TZS 30,000 per stay. State amounts here, not in the headline price.' },
    ],
  },
  'residential-property': {
    assetType: 'property',
    defaultMode: 'enquiry_only',
    defaultUnit: 'per_month',
    fields: [
      { key: 'propertyKind', label: 'Property type', kind: 'select', required: true, options: ['house', 'apartment', 'townhouse', 'studio', 'duplex'] },
      { key: 'bedrooms', label: 'Bedrooms', kind: 'number', required: true, min: 0, max: 20, placeholder: '3' },
      { key: 'bathrooms', label: 'Bathrooms', kind: 'number', required: true, min: 0, max: 20, placeholder: '2' },
      { key: 'toilets', label: 'Toilets', kind: 'number', min: 0, max: 20, placeholder: '2' },
      { key: 'kitchens', label: 'Kitchens', kind: 'number', min: 0, max: 10, placeholder: '1' },
      { key: 'floors', label: 'Floors', kind: 'number', min: 0, max: 50, placeholder: '1' },
      { key: 'yearBuilt', label: 'Year built', kind: 'number', min: 1900, max: 2100, placeholder: '2015' },
      { key: 'builtInWardrobes', label: 'Built-in wardrobes', kind: 'select', options: YES_NO },
      { key: 'waterHeater', label: 'Water heater', kind: 'select', options: YES_NO },
      { key: 'balconyOrTerrace', label: 'Balcony or terrace', kind: 'select', options: YES_NO },
      { key: 'sharedPool', label: 'Shared pool', kind: 'select', options: YES_NO },
      { key: 'fittedKitchen', label: 'Fitted kitchen', kind: 'select', options: YES_NO },
      { key: 'servantQuarter', label: 'Servant quarter (DSQ)', kind: 'select', options: YES_NO },
      { key: 'petsAllowed', label: 'Pets allowed', kind: 'select', options: YES_NO },
      { key: 'floorAreaSqm', label: 'Floor area', kind: 'number', unit: 'sqm', min: 0, placeholder: '120' },
      { key: 'plotAreaSqm', label: 'Plot area', kind: 'number', unit: 'sqm', min: 0, placeholder: '600' },
      { key: 'furnished', label: 'Furnished', kind: 'select', options: FURNISHED },
      { key: 'hasParking', label: 'Parking available', kind: 'select', options: YES_NO_UNKNOWN },
      { key: 'parkingSpaces', label: 'Parking spaces', kind: 'number', min: 0, max: 20, placeholder: '2' },
      { key: 'condition', label: 'Condition', kind: 'select', options: CONDITION },
      { key: 'availableFrom', label: 'Available from', kind: 'text', placeholder: '1 February 2026' },
      { key: 'amenities', label: 'Amenities', kind: 'tags', options: AMENITIES },
      { key: 'utilities', label: 'Utilities', kind: 'tags', options: UTILITIES },
      { key: 'securityFeatures', label: 'Security features', kind: 'tags', options: SECURITY },
      { key: 'termsNotes', label: 'Rental or sale terms', kind: 'textarea', placeholder: '12 month lease. Viewing by appointment.' },
      { key: 'availabilityNotes', label: 'Availability notes', kind: 'textarea', placeholder: 'Available from 1 February.' },
      { key: 'additionalChargesNotes', label: 'Extra charges', kind: 'textarea', placeholder: 'Service charge TZS 100,000 per month.' },
    ],
  },
  'commercial-property': {
    assetType: 'property',
    defaultMode: 'enquiry_only',
    defaultUnit: 'per_month',
    fields: [
      { key: 'propertyKind', label: 'Property type', kind: 'select', required: true, options: ['office', 'shop', 'warehouse', 'showroom', 'mixed_use'] },
      { key: 'floorAreaSqm', label: 'Floor area', kind: 'number', required: true, unit: 'sqm', min: 0, placeholder: '200' },
      { key: 'plotAreaSqm', label: 'Plot area', kind: 'number', unit: 'sqm', min: 0, placeholder: '800' },
      { key: 'bathrooms', label: 'Bathrooms', kind: 'number', min: 0, max: 20, placeholder: '2' },
      { key: 'toilets', label: 'Toilets', kind: 'number', min: 0, max: 20, placeholder: '2' },
      { key: 'floors', label: 'Floors', kind: 'number', min: 0, max: 50, placeholder: '1' },
      { key: 'yearBuilt', label: 'Year built', kind: 'number', min: 1900, max: 2100, placeholder: '2012' },
      { key: 'hasParking', label: 'Parking available', kind: 'select', options: YES_NO_UNKNOWN },
      { key: 'parkingSpaces', label: 'Parking spaces', kind: 'number', min: 0, max: 100, placeholder: '6' },
      { key: 'availableFrom', label: 'Available from', kind: 'text', placeholder: 'Immediately' },
      { key: 'condition', label: 'Condition', kind: 'select', options: CONDITION },
      { key: 'utilities', label: 'Utilities', kind: 'tags', options: UTILITIES },
      { key: 'securityFeatures', label: 'Security features', kind: 'tags', options: SECURITY },
      { key: 'termsNotes', label: 'Lease or sale terms', kind: 'textarea', placeholder: '3 year lease, annual escalation 5%.' },
      { key: 'availabilityNotes', label: 'Availability notes', kind: 'textarea' },
      { key: 'additionalChargesNotes', label: 'Extra charges', kind: 'textarea', placeholder: 'Service charge and parking rates where applicable.' },
    ],
  },
  land: {
    assetType: 'land_parcel',
    defaultMode: 'offer_and_deal',
    defaultUnit: 'total',
    fields: [
      { key: 'landType', label: 'Land type', kind: 'select', required: true, options: ['residential', 'agricultural', 'commercial', 'mixed', 'other'] },
      { key: 'areaValue', label: 'Plot size', kind: 'number', required: true, min: 0, placeholder: '800', hint: 'Enter the size and choose its unit below.' },
      { key: 'areaUnit', label: 'Measurement unit', kind: 'select', required: true, options: ['sqm', 'hectare', 'acre'] },
      { key: 'plotReference', label: 'Parcel or plot reference', kind: 'text', placeholder: 'Block 12, Plot 45 (as shown on your survey plan)' },
      { key: 'titled', label: 'Title status', kind: 'select', options: TITLE_STATE, hint: 'State it plainly — never claim more than you hold.' },
      { key: 'fenced', label: 'Fenced', kind: 'select', options: YES_NO },
      { key: 'intendedUse', label: 'Intended use', kind: 'text', placeholder: 'Residential housing, farming' },
      { key: 'zoningNotes', label: 'Zoning information', kind: 'textarea', placeholder: 'What the local plan allows, if known.' },
      { key: 'hasRoadAccess', label: 'Road access', kind: 'select', options: ['tarmac', 'gravel', 'dirt_track', 'none'] },
      { key: 'hasElectricity', label: 'Electricity', kind: 'select', options: UTILITY_AVAIL },
      { key: 'hasWater', label: 'Water', kind: 'select', options: UTILITY_AVAIL },
      { key: 'utilitiesNotes', label: 'Utilities nearby', kind: 'textarea', placeholder: 'Water and electricity along the boundary road.' },
      { key: 'terrainNotes', label: 'Terrain', kind: 'textarea', placeholder: 'Flat, well drained, no flood risk observed.' },
      { key: 'boundaryNotes', label: 'Boundaries', kind: 'textarea', placeholder: 'Beacons in place. Neighbours to the east and south.' },
      { key: 'coordinatesNote', label: 'Location coordinates', kind: 'text', placeholder: 'Optional center point, decimal degrees' },
      { key: 'documentationNotes', label: 'Documentation you hold', kind: 'textarea', placeholder: 'Title deed available on viewing. Details are confirmed during due diligence.' },
      { key: 'saleOrLeaseTerms', label: 'Sale or lease terms', kind: 'textarea', placeholder: 'Price is for the full plot. Serious buyers only.' },
    ],
  },
  vehicles: {
    assetType: 'vehicle',
    defaultMode: 'managed_booking',
    defaultUnit: 'per_day',
    fields: [
      { key: 'make', label: 'Make', kind: 'text', required: true, placeholder: 'Toyota' },
      { key: 'model', label: 'Model', kind: 'text', required: true, placeholder: 'RAV4' },
      { key: 'trim', label: 'Trim or variant', kind: 'text', placeholder: 'XLE Hybrid' },
      { key: 'year', label: 'Year of manufacture', kind: 'number', required: true, min: 1990, max: 2030, placeholder: '2019' },
      { key: 'vehicleCategory', label: 'Vehicle category', kind: 'select', options: ['car', 'suv', 'van', 'pickup', 'motorcycle', 'truck'] },
      { key: 'bodyType', label: 'Body type', kind: 'select', options: ['hatchback', 'sedan', 'estate', 'suv', 'pickup', 'van', 'coupe', 'convertible'] },
      { key: 'transmission', label: 'Transmission', kind: 'select', required: true, options: ['automatic', 'manual'] },
      { key: 'fuelEnergy', label: 'Fuel type', kind: 'select', options: ['petrol', 'diesel', 'hybrid', 'electric', 'lpg'] },
      { key: 'mileageKm', label: 'Mileage', kind: 'number', unit: 'km', min: 0, placeholder: '85000' },
      { key: 'engineCapacityCc', label: 'Engine capacity', kind: 'number', unit: 'cc', min: 0, max: 10000, placeholder: '1998' },
      { key: 'drivetrain', label: 'Drivetrain', kind: 'select', options: ['fwd', 'rwd', 'awd', '4wd'] },
      { key: 'colour', label: 'Colour', kind: 'text', placeholder: 'Pearl white' },
      { key: 'passengerCapacity', label: 'Passenger capacity', kind: 'number', min: 1, max: 60, placeholder: '5' },
      { key: 'seatingCapacity', label: 'Seating capacity', kind: 'number', min: 1, max: 60, placeholder: '5' },
      { key: 'features', label: 'Features', kind: 'tags', options: VEHICLE_FEATURES },
      { key: 'condition', label: 'Condition', kind: 'select', options: CONDITION },
      { key: 'registrationStatus', label: 'Registration status', kind: 'select', options: ['registered', 'change_of_ownership', 'imported_tax_paid'] },
      { key: 'insuranceStatus', label: 'Insurance', kind: 'select', options: ['insured', 'third_party', 'not_insured'] },
      { key: 'serviceHistoryNotes', label: 'Service history', kind: 'textarea', placeholder: 'Full dealer history, last service March 2025.' },
      { key: 'rentalAvailability', label: 'Rental availability', kind: 'textarea', placeholder: 'Available daily. Advance booking preferred.' },
      { key: 'driverOptions', label: 'Driving options', kind: 'select', options: ['self_drive', 'chauffeur', 'either'] },
      { key: 'rentalConditionsNotes', label: 'Rental conditions and deposit', kind: 'textarea', placeholder: 'Valid licence required. Refundable deposit TZS 200,000.' },
    ],
  },
  equipment: {
    assetType: 'equipment',
    defaultMode: 'enquiry_only',
    defaultUnit: 'per_day',
    fields: [
      { key: 'equipmentKind', label: 'Equipment category', kind: 'select', required: true, options: ['excavator', 'loader', 'crane', 'generator', 'tractor', 'compactor', 'scaffolding', 'other'] },
      { key: 'make', label: 'Manufacturer', kind: 'text', required: true, placeholder: 'Caterpillar' },
      { key: 'model', label: 'Model', kind: 'text', required: true, placeholder: '320D' },
      { key: 'year', label: 'Year', kind: 'number', min: 1980, max: 2030, placeholder: '2018' },
      { key: 'modelYear', label: 'Model year', kind: 'number', min: 1980, max: 2030, placeholder: '2018' },
      { key: 'condition', label: 'Operating condition', kind: 'select', required: true, options: CONDITION },
      { key: 'capacityNotes', label: 'Capacity', kind: 'text', placeholder: '1.2 m3 bucket' },
      { key: 'serialNumberMasked', label: 'Serial / asset number (last digits)', kind: 'text', placeholder: '…4821', hint: 'Only the last few characters — enough to identify the machine without exposing a full identifier.' },
      { key: 'fuelType', label: 'Fuel type', kind: 'select', options: ['diesel', 'petrol', 'electric', 'hybrid', 'gas'] },
      { key: 'technicalSpecs', label: 'Technical specifications', kind: 'textarea', placeholder: 'Rated power, dimensions, attachments included.' },
      { key: 'powerRequirements', label: 'Power requirements', kind: 'text', placeholder: 'Diesel, 3 phase electrical supply on site' },
      { key: 'requiresOperator', label: 'Operator required', kind: 'select', options: ['operator_included', 'operator_available', 'customer_provides_operator'] },
      { key: 'rentalOrSaleTerms', label: 'Rental or sale terms', kind: 'textarea', placeholder: 'Day and week rates. Sale considered for the right price.' },
      { key: 'availabilityNotes', label: 'Availability', kind: 'textarea', placeholder: 'Available from Monday. Long term hire negotiable.' },
      { key: 'deliveryNotes', label: 'Delivery and transport', kind: 'textarea', placeholder: 'Delivery within the region at cost. Collection from yard.' },
      { key: 'transportNotes', label: 'Transport notes', kind: 'textarea', placeholder: 'Low-bed trailer available. Machine is road-legal to 40 km.' },
      { key: 'safetyRequirements', label: 'Safety requirements', kind: 'textarea', placeholder: 'PPE required on site. Lifting plan for crane work.' },
    ],
  },
  other: {
    assetType: 'other',
    defaultMode: 'enquiry_only',
    defaultUnit: 'total',
    fields: [
      { key: 'description', label: 'About this asset', kind: 'textarea', placeholder: 'Describe condition, size and what is included.' },
    ],
  },
};

/** Short category blurbs used on the homepage tiles and section headers. */
export const CATEGORY_INTRO: Record<string, { title: string; blurb: string }> = {
  stays: { title: 'Stays', blurb: 'Rooms, guesthouses and serviced apartments across East Africa, booked online where the supplier is approved.' },
  'residential-property': { title: 'Residential property', blurb: 'Homes to rent or buy across East African neighbourhoods, with viewings and offers tracked in SpaceCadet.' },
  'commercial-property': { title: 'Commercial property', blurb: 'Offices, shops and warehouses for lease or sale, with terms stated up front.' },
  land: { title: 'Land', blurb: 'Residential and agricultural plots. Documentation status is stated exactly as reviewed, never overstated.' },
  vehicles: { title: 'Vehicles', blurb: 'Cars and vans for hire or sale from local suppliers. Hire prices show the daily rate and deposit terms.' },
  equipment: { title: 'Equipment', blurb: 'Construction and agricultural equipment for hire, with delivery options stated by the supplier.' },
};

/** Boolean columns fed by yes/no selects (persisted as real booleans). */
const BOOLEAN_KEYS = new Set([
  'hasParking', 'builtInWardrobes', 'waterHeater', 'balconyOrTerrace', 'sharedPool',
  'fittedKitchen', 'servantQuarter', 'petsAllowed', 'fenced',
]);

/** Human-readable multiword labels for persisted enum-ish values. */
export function prettyValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value.toLocaleString('en-GB');
  if (typeof value === 'string') {
    return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return '';
}

/**
 * Render persisted asset details as labelled rows for the public detail
 * page. Only known, non-empty fields are returned, in catalogue order,
 * so the page reads like a specification sheet rather than a raw dump.
 * Seller-supplied facts are labelled as such by the page section heading.
 */
export function specRows(
  categorySlug: string,
  details: Record<string, unknown> | null,
): Array<{ label: string; value: string }> {
  if (!details) return [];
  const spec = CATEGORY_SPECS[categorySlug];
  if (!spec) return [];
  const rows: Array<{ label: string; value: string }> = [];
  for (const field of spec.fields) {
    const raw = details[field.key];
    if (raw === undefined || raw === null || raw === '') continue;
    if (Array.isArray(raw)) {
      if (raw.length === 0) continue;
      rows.push({ label: field.label, value: raw.map((v) => prettyValue(v)).join(', ') });
      continue;
    }
    const value = prettyValue(raw);
    if (!value) continue;
    rows.push({ label: field.label, value: field.unit ? `${value} ${field.unit}` : value });
  }
  return rows;
}

/** Compact chips for cards and headers (space, beds, year, capacity...). */
export function specChips(
  categorySlug: string,
  details: Record<string, unknown> | null,
  locale: 'en' | 'sw',
): string[] {
  if (!details) return [];
  const sw = locale === 'sw';
  const num = (k: string) => {
    const v = details[k];
    return typeof v === 'number' ? v : null;
  };
  const str = (k: string) => {
    const v = details[k];
    return typeof v === 'string' && v !== '' ? v : null;
  };
  const chips: string[] = [];
  if (num('bedrooms') !== null) chips.push(`${num('bedrooms')} ${sw ? 'vyumba' : 'bedrooms'}`);
  if (num('bathrooms') !== null) chips.push(`${num('bathrooms')} ${sw ? 'bafu' : 'bathrooms'}`);
  if (num('toilets') !== null) chips.push(`${num('toilets')} ${sw ? 'vyoo' : 'toilets'}`);
  if (num('kitchens') !== null) {
    const bedsWord = sw ? 'jiko' : num('kitchens') === 1 ? 'kitchen' : 'kitchens';
    chips.push(`${num('kitchens')} ${bedsWord}`);
  }
  if (num('guestCapacity') !== null) chips.push(`${num('guestCapacity')} ${sw ? 'wageni' : 'guests'}`);
  if (num('floorAreaSqm') !== null) chips.push(`${num('floorAreaSqm')} sqm`);
  if (num('areaSqmNormalized') !== null) chips.push(`${num('areaSqmNormalized')} sqm`);
  if (str('make')) chips.push([str('make'), str('model')].filter(Boolean).join(' '));
  if (num('year')) chips.push(String(num('year')));
  if (str('transmission')) chips.push(str('transmission')!);
  if (num('mileageKm') !== null) chips.push(`${num('mileageKm')?.toLocaleString()} km`);
  if (str('condition')) chips.push(`${sw ? 'Hali' : 'Condition'}: ${str('condition')}`);
  const amenities = details['amenities'];
  if (Array.isArray(amenities)) {
    for (const a of amenities.slice(0, 4)) if (typeof a === 'string') chips.push(a.replace(/_/g, ' '));
  }
  return chips.slice(0, 8);
}

/**
 * Validate the seller form values against the catalogue before anything
 * is sent to the API. Returns a map of field key → message, or {} when
 * valid. The API enforces the same rules again server-side.
 */
export function validateSpecs(
  categorySlug: string,
  values: Record<string, string | string[]>,
): Record<string, string> {
  const spec = CATEGORY_SPECS[categorySlug];
  if (!spec) return {};
  const errors: Record<string, string> = {};
  for (const field of spec.fields) {
    const value = values[field.key];
    const empty =
      value === undefined ||
      value === '' ||
      (Array.isArray(value) && value.length === 0);
    if (field.required && empty) {
      errors[field.key] = `${field.label} is required.`;
      continue;
    }
    if (empty) continue;
    if (field.kind === 'number') {
      const n = Number(Array.isArray(value) ? '' : value);
      if (!Number.isFinite(n)) {
        errors[field.key] = `${field.label} must be a number.`;
      } else if (field.min !== undefined && n < field.min) {
        errors[field.key] = `${field.label} must be at least ${field.min}.`;
      } else if (field.max !== undefined && n > field.max) {
        errors[field.key] = `${field.label} must be at most ${field.max}.`;
      }
    }
  }
  return errors;
}

/**
 * Convert raw form values into the typed `details` payload the API
 * accepts: numbers become numbers, `yes/no/not_sure` parking becomes a
 * boolean where the table expects one, empty values are dropped, and
 * land area is normalized to square metres for search comparisons.
 */
export function buildDetailsPayload(
  categorySlug: string,
  values: Record<string, string | string[]>,
): Record<string, unknown> {
  const spec = CATEGORY_SPECS[categorySlug];
  const payload: Record<string, unknown> = {};
  if (!spec) return payload;
  for (const field of spec.fields) {
    const value = values[field.key];
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    if (field.kind === 'number') {
      const n = Number(Array.isArray(value) ? '' : value);
      if (Number.isFinite(n)) payload[field.key] = n;
    } else if (field.kind === 'tags') {
      payload[field.key] = Array.isArray(value) ? value : [value];
    } else if (BOOLEAN_KEYS.has(field.key) && typeof value === 'string') {
      payload[field.key] = value === 'yes';
    } else {
      payload[field.key] = value;
    }
  }
  // Land: normalize to sqm so search ranges compare like with like.
  if (categorySlug === 'land') {
    const area = Number(payload['areaValue']);
    const unit = typeof payload['areaUnit'] === 'string' ? payload['areaUnit'] : 'sqm';
    if (Number.isFinite(area) && area > 0) {
      const factor = unit === 'hectare' ? 10000 : unit === 'acre' ? 4046.86 : 1;
      payload['areaSqmNormalized'] = Math.round(area * factor * 100) / 100;
    }
  }
  return payload;
}
