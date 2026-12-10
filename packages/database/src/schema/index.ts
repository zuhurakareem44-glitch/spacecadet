/**
 * SpaceCadet relational schema (SPEC §7). Asset ≠ Listing ≠ Offer ≠ Deal ≠
 * Booking ≠ Payment are separate tables with real FKs; typed asset detail
 * tables hang off `assets` with one-row-per-asset uniqueness.
 */
export * from './identity.js';
export * from './geography.js';
export * from './assets.js';
export * from './listings.js';
export * from './crm.js';
export * from './bookings.js';
export * from './payments.js';
export * from './trust.js';
export * from './system.js';
export * from './reviews.js';
