-- Category-specific asset specifications (§4 of polish brief).
-- All columns are nullable seller-supplied facts; nothing implies verification.
ALTER TABLE "property_details" ADD COLUMN "parking_spaces" integer;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "amenities" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "utilities" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "security_features" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "additional_charges_notes" text;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "availability_notes" text;
--> statement-breakpoint
ALTER TABLE "property_details" ADD COLUMN "terms_notes" text;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "floor_area_sqm" double precision;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "furnished" text;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "has_parking" boolean;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "parking_spaces" integer;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "utilities" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "security_features" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "condition" text;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "availability_notes" text;
--> statement-breakpoint
ALTER TABLE "accommodation_details" ADD COLUMN "additional_charges_notes" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "land_type" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "plot_reference" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "intended_use" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "zoning_notes" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "boundary_notes" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "coordinates_note" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "documentation_notes" text;
--> statement-breakpoint
ALTER TABLE "land_details" ADD COLUMN "sale_or_lease_terms" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "vehicle_category" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "engine_capacity_cc" integer;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "insurance_status" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "rental_availability" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "driver_options" text;
--> statement-breakpoint
ALTER TABLE "vehicle_details" ADD COLUMN "rental_conditions_notes" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "year" integer;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "technical_specs" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "power_requirements" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "rental_or_sale_terms" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "availability_notes" text;
--> statement-breakpoint
ALTER TABLE "equipment_details" ADD COLUMN "delivery_notes" text;
