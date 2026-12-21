CREATE TABLE "assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"list_id" text NOT NULL,
	"giver_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"reveal_token_hash" text NOT NULL,
	"reveal_token_encrypted" text NOT NULL,
	"revealed_at" timestamp (3) with time zone,
	"delivery_version" integer DEFAULT 1 NOT NULL,
	"email_status" text DEFAULT 'pending' NOT NULL,
	"last_email_sent_at" timestamp (3) with time zone,
	"last_email_error" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_giverId_unique" UNIQUE("giver_id"),
	CONSTRAINT "assignments_recipientId_unique" UNIQUE("recipient_id"),
	CONSTRAINT "assignments_no_self_draw_check" CHECK ("assignments"."giver_id" <> "assignments"."recipient_id"),
	CONSTRAINT "assignments_email_status_check" CHECK ("assignments"."email_status" IN ('pending', 'sent', 'failed')),
	CONSTRAINT "assignments_delivery_version_check" CHECK ("assignments"."delivery_version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_list_id_secret_santa_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."secret_santa_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_giver_id_participants_id_fk" FOREIGN KEY ("giver_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_recipient_id_participants_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignments_list_id_idx" ON "assignments" USING btree ("list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_reveal_token_hash_idx" ON "assignments" USING btree ("reveal_token_hash");