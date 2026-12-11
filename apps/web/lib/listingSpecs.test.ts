/**
 * Unit tests for the category specification catalogue (polish brief §4).
 * These pin the client contract that mirrors the API validation:
 * required fields, numeric bounds, the parking boolean conversion, and
 * land area normalization.
 */
import { describe, expect, it } from 'vitest';
import {
  buildDetailsPayload,
  specRows,
  validateSpecs,
} from './listingSpecs';

describe('validateSpecs', () => {
  it('requires the mandatory vehicle fields', () => {
    const errors = validateSpecs('vehicles', { make: 'Toyota' });
    expect(errors['model']).toBeDefined();
    expect(errors['year']).toBeDefined();
    expect(errors['transmission']).toBeDefined();
    expect(errors['make']).toBeUndefined();
  });

  it('enforces numeric bounds for the year', () => {
    const errors = validateSpecs('vehicles', {
      make: 'Toyota',
      model: 'RAV4',
      year: '1800',
      transmission: 'automatic',
    });
    expect(errors['year']).toBe('Year of manufacture must be at least 1990.');
  });

  it('accepts a complete stay specification', () => {
    const errors = validateSpecs('stays', {
      unitKind: 'serviced_apartment',
      guestCapacity: '2',
      bedrooms: '1',
      furnished: 'furnished',
      amenities: ['wifi', 'workspace'],
    });
    expect(errors).toEqual({});
  });

  it('requires land type, size and unit', () => {
    const errors = validateSpecs('land', { intendedUse: 'Housing' });
    expect(errors['landType']).toBeDefined();
    expect(errors['areaValue']).toBeDefined();
    expect(errors['areaUnit']).toBeDefined();
  });
});

describe('buildDetailsPayload', () => {
  it('converts numbers and drops empty values', () => {
    const payload = buildDetailsPayload('vehicles', {
      make: 'Toyota',
      model: 'RAV4',
      year: '2019',
      mileageKm: '',
      transmission: 'automatic',
    });
    expect(payload['year']).toBe(2019);
    expect(payload['mileageKm']).toBeUndefined();
    expect(payload['make']).toBe('Toyota');
  });

  it('converts the parking tri-state to a boolean', () => {
    const payload = buildDetailsPayload('stays', { hasParking: 'yes' });
    expect(payload['hasParking']).toBe(true);
    const no = buildDetailsPayload('stays', { hasParking: 'no' });
    expect(no['hasParking']).toBe(false);
  });

  it('normalizes land area to square metres', () => {
    const acre = buildDetailsPayload('land', { areaValue: '2', areaUnit: 'acre' });
    expect(acre['areaSqmNormalized']).toBeCloseTo(8093.72, 1);
    const hectare = buildDetailsPayload('land', { areaValue: '1.5', areaUnit: 'hectare' });
    expect(hectare['areaSqmNormalized']).toBe(15000);
    const sqm = buildDetailsPayload('land', { areaValue: '800', areaUnit: 'sqm' });
    expect(sqm['areaSqmNormalized']).toBe(800);
  });

  it('keeps tag selections as arrays', () => {
    const payload = buildDetailsPayload('stays', { amenities: ['wifi', 'parking'] });
    expect(payload['amenities']).toEqual(['wifi', 'parking']);
  });

  it('converts every yes/no property feature to a boolean', () => {
    const payload = buildDetailsPayload('residential-property', {
      propertyKind: 'house',
      bedrooms: '3',
      bathrooms: '2',
      toilets: '3',
      kitchens: '1',
      fittedKitchen: 'yes',
      builtInWardrobes: 'yes',
      waterHeater: 'no',
      servantQuarter: 'yes',
      petsAllowed: 'no',
    });
    expect(payload['toilets']).toBe(3);
    expect(payload['kitchens']).toBe(1);
    expect(payload['fittedKitchen']).toBe(true);
    expect(payload['builtInWardrobes']).toBe(true);
    expect(payload['waterHeater']).toBe(false);
    expect(payload['servantQuarter']).toBe(true);
    expect(payload['petsAllowed']).toBe(false);
  });

  it('carries the new stay, vehicle, land and equipment fields through', () => {
    const stay = buildDetailsPayload('stays', {
      unitKind: 'room',
      guestCapacity: '2',
      toilets: '2',
      ensuiteBathrooms: '1',
      kitchenAccess: 'full_kitchen',
      petsAllowed: 'yes',
    });
    expect(stay['ensuiteBathrooms']).toBe(1);
    expect(stay['kitchenAccess']).toBe('full_kitchen');
    expect(stay['petsAllowed']).toBe(true);

    const vehicle = buildDetailsPayload('vehicles', {
      make: 'Toyota',
      model: 'Land Cruiser',
      year: '2021',
      transmission: 'automatic',
      drivetrain: '4wd',
      colour: 'Silver',
      seatingCapacity: '7',
      features: ['reverse_camera', 'cruise_control'],
    });
    expect(vehicle['drivetrain']).toBe('4wd');
    expect(vehicle['seatingCapacity']).toBe(7);
    expect(vehicle['features']).toEqual(['reverse_camera', 'cruise_control']);

    const land = buildDetailsPayload('land', {
      landType: 'residential',
      areaValue: '800',
      areaUnit: 'sqm',
      titled: 'titled',
      fenced: 'yes',
      hasElectricity: 'on_plot',
      hasWater: 'nearby',
    });
    expect(land['titled']).toBe('titled');
    expect(land['fenced']).toBe(true);
    expect(land['hasElectricity']).toBe('on_plot');

    const equipment = buildDetailsPayload('equipment', {
      equipmentKind: 'excavator',
      make: 'Komatsu',
      model: 'PC200',
      condition: 'good',
      modelYear: '2019',
      serialNumberMasked: '…4821',
      fuelType: 'diesel',
    });
    expect(equipment['modelYear']).toBe(2019);
    expect(equipment['serialNumberMasked']).toBe('…4821');
    expect(equipment['fuelType']).toBe('diesel');
  });
});

describe('specRows', () => {
  it('renders labelled rows in catalogue order and skips empties', () => {
    const rows = specRows('vehicles', {
      make: 'Toyota',
      model: 'RAV4',
      year: 2019,
      transmission: 'automatic',
      mileageKm: 85000,
      condition: '',
      amenities: undefined,
    });
    const labels = rows.map((r) => r.label);
    expect(labels).toContain('Make');
    expect(labels).toContain('Model');
    expect(labels).toContain('Year of manufacture');
    expect(labels).not.toContain('Condition');
    const mileage = rows.find((r) => r.label === 'Mileage');
    expect(mileage?.value).toBe('85,000 km');
  });

  it('returns an empty list when details are missing', () => {
    expect(specRows('vehicles', null)).toEqual([]);
    expect(specRows('unknown-category', { make: 'Toyota' })).toEqual([]);
  });
});
