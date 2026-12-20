CREATE TABLE "participants" (
	"id" text PRIMARY KEY NOT NULL,
	"list_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"gift_hint" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_list_id_secret_santa_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."secret_santa_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "participants_list_id_email_idx" ON "participants" USING btree ("list_id","email");