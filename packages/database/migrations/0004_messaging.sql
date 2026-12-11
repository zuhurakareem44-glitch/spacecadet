-- Messaging: read receipts, soft-delete, reports, mutes, blocks, typing.
ALTER TABLE "conversations" ADD COLUMN "updated_at" timestamptz DEFAULT now() NOT NULL;
--> statement-breakpoint
UPDATE "conversations" SET "updated_at" = "created_at";
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "read_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "deleted_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "client_message_id" text;
--> statement-breakpoint
ALTER TABLE "conversation_participants" ADD COLUMN "last_read_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "conversation_participants" ADD COLUMN "last_seen_at" timestamptz;
--> statement-breakpoint
CREATE TABLE "message_reads" (
  "message_id" uuid NOT NULL REFERENCES "messages"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "read_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "message_reads_pkey" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "message_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL REFERENCES "messages"("id") ON DELETE CASCADE,
  "conversation_id" uuid NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
  "reporter_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "reason" text NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "message_reports_status_idx" ON "message_reports" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "message_reports_message_idx" ON "message_reports" USING btree ("message_id");
--> statement-breakpoint
CREATE TABLE "conversation_mutes" (
  "conversation_id" uuid NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "muted_until" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "conversation_mutes_pkey" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "conversation_blocks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
  "blocker_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "blocked_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "conversation_blocks_unique" UNIQUE("conversation_id","blocker_user_id","blocked_user_id")
);
--> statement-breakpoint
CREATE TABLE "conversation_typing" (
  "conversation_id" uuid NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "typing_until" timestamptz NOT NULL,
  CONSTRAINT "conversation_typing_pkey" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
CREATE INDEX "conversation_participants_user_idx" ON "conversation_participants" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "conversations_updated_idx" ON "conversations" USING btree ("updated_at" DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX "messages_client_message_id_unique" ON "messages" USING btree ("conversation_id","client_message_id") WHERE "client_message_id" IS NOT NULL;
