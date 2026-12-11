-- Complete per-category specifications (§house/vehicle/land normal specs)
-- plus scaling indexes for the discovery hot path.
-- All new columns are nullable seller-supplied facts; nothing implies verification.

-- ── Property (houses, apartments, commercial) ────────────────────────────
ALTER TABLE "property_details" ADD COLUMN "kitchens" integer;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "toilets" integer;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "floors" integer;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "year_built" integer;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "built_in_wardrobes" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "water_heater" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "balcony_or_terrace" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "shared_pool" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "fitted_kitchen" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "servant_quarter" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "pets_allowed" boolean;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "available_from" text;
--> statement-breakpoint

-- ── Accommodation (stays) ────────────────────────────────────────────────
ALTER TABLE "accommodation_details" ADD COLUMN "toilets" integer;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "ensuite_bathrooms" integer;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "kitchen_access" text;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "pets_allowed" boolean;
--> statement-breakpoint

-- ── Vehicles ─────────────────────────────────────────────────────────────
ALTER TABLE "vehicle_details" ADD COLUMN "drivetrain" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "colour" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "seating_capacity" integer;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "features" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "service_history_notes" text;
--> statement-breakpoint

-- ── Land ─────────────────────────────────────────────────────────────────
ALTER TABLE "land_details" ADD COLUMN "has_electricity" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "has_water" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "fenced" boolean;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "titled" text;
--> statement-breakpoint

-- ── Equipment ────────────────────────────────────────────────────────────
ALTER TABLE "equipment_details" ADD COLUMN "model_year" integer;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "serial_number_masked" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "fuel_type" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "transport_notes" text;
--> statement-breakpoint

-- ── Scaling: discovery hot-path indexes ──────────────────────────────────
-- Composite covering status+category+publish date; offers by listing+active;
-- content lookups by listing/latest; media cover picks.
CREATE INDEX "listings_published_idx" ON "listings" USING btree ("status","category_slug","published_at");
--> statement-breakpoint
CREATE INDEX "offers_listing_active_idx" ON "listing_offers" USING btree ("listing_id","is_active");
--> statement-breakpoint
CREATE INDEX "content_listing_version_idx" ON "listing_content_versions" USING btree ("listing_id","version");
--> statement-breakpoint
CREATE INDEX "media_listing_cover_idx" ON "listing_media" USING btree ("listing_id","is_cover","moderation_state");
--> statement-breakpoint
CREATE INDEX "assets_locality_idx" ON "assets" USING btree ("locality_id");
--> statement-breakpoint
CREATE INDEX "property_bedrooms_idx" ON "property_details" USING btree ("bedrooms","bathrooms");
--> statement-breakpoint
CREATE INDEX "accommodation_bedrooms_idx" ON "accommodation_details" USING btree ("bedrooms","bathrooms");
--> statement-breakpoint
CREATE INDEX "vehicle_make_year_idx" ON "vehicle_details" USING btree ("make","year");
--> statement-breakpoint
CREATE INDEX "land_area_idx" ON "land_details" USING btree ("area_sqm_normalized");
--> statement-breakpoint

-- Fuzzy keyword search: trigram index on content titles/descriptions.
-- Guarded: environments without the contrib extension (notably the
-- embedded PGlite used in dev/tests) skip the trigram indexes and fall
-- back to ILIKE; managed Postgres (Neon) has pg_trgm and gets the indexes.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX IF NOT EXISTS "content_title_trgm_idx" ON "listing_content_versions" USING gin ("title" gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS "content_desc_trgm_idx" ON "listing_content_versions" USING gin ("description" gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm unavailable in this environment; trigram indexes skipped: %', SQLERRM;
END $$;
