CREATE TABLE "secret_santa_lists" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"exchange_date" text,
	"budget" text,
	"description" text,
	"passphrase_hash" text NOT NULL,
	"passphrase_salt" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secret_santa_lists_status_check" CHECK ("secret_santa_lists"."status" IN ('draft', 'drawn'))
);
