CREATE TABLE "pages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"page" varchar(50) NOT NULL,
	"section" varchar(50) NOT NULL,
	"data" jsonb NOT NULL,
	"status" varchar(30) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "pages_page_section_unique" ON "pages" USING btree ("page","section") WHERE "pages"."deleted_at" is null;