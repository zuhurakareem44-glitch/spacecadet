CREATE TABLE "listing_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"last_viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_views_unique" UNIQUE("user_id","listing_id")
);
--> statement-breakpoint
ALTER TABLE "listing_media" ADD COLUMN "processing_state" text DEFAULT 'intent_pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "listing_media" ADD COLUMN "uploaded_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "listing_media" ADD COLUMN "declared_content_type" text;--> statement-breakpoint
ALTER TABLE "listing_media" ADD COLUMN "declared_size_bytes" integer;--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_views_user_idx" ON "listing_views" USING btree ("user_id","last_viewed_at");--> statement-breakpoint
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;