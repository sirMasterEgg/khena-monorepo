CREATE TABLE "care_instructions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"instruction" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
CREATE TABLE "finishes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
CREATE TABLE "room_types" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "room_type_id" uuid;--> statement-breakpoint
-- Backfill: kategori lama masuk room type "General" (dibuat hanya kalau ada kategori).
INSERT INTO "room_types" ("id", "name", "slug", "sort_order", "created_by", "updated_by")
SELECT gen_random_uuid(), 'General', 'general', 0, 'system', 'system'
WHERE EXISTS (SELECT 1 FROM "categories");--> statement-breakpoint
UPDATE "categories" SET "room_type_id" = (SELECT "id" FROM "room_types" WHERE "slug" = 'general' AND "deleted_at" IS NULL LIMIT 1) WHERE "room_type_id" IS NULL;--> statement-breakpoint
ALTER TABLE "categories" ALTER COLUMN "room_type_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "colors" ADD COLUMN "finish_id" uuid;--> statement-breakpoint
ALTER TABLE "colors" ADD COLUMN "swatch_media_id" uuid;--> statement-breakpoint
ALTER TABLE "colors" ADD COLUMN "notes" text;--> statement-breakpoint
CREATE UNIQUE INDEX "finishes_name_unique" ON "finishes" USING btree (lower("name")) WHERE "finishes"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "room_types_slug_unique" ON "room_types" USING btree ("slug") WHERE "room_types"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "colors" ADD CONSTRAINT "colors_finish_id_finishes_id_fk" FOREIGN KEY ("finish_id") REFERENCES "public"."finishes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "colors" ADD CONSTRAINT "colors_swatch_media_id_media_id_fk" FOREIGN KEY ("swatch_media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;