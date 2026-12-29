CREATE TABLE "page_uploads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"object_key" varchar(500) NOT NULL,
	"upload_id" text NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"status" varchar(30) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
CREATE INDEX "page_uploads_deleted_at_idx" ON "page_uploads" USING btree ("deleted_at");