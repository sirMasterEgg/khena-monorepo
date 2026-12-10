CREATE TABLE "product_care_instructions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"care_instruction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
CREATE TABLE "product_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(320) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" varchar(320) NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(320)
);
--> statement-breakpoint
ALTER TABLE "products" RENAME COLUMN "length_cm" TO "depth_cm";--> statement-breakpoint
ALTER TABLE "product_images" ADD COLUMN "media_id" uuid;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "discount_percent" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "capital_price" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "marketplace_price" bigint;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "product_dimension_media_id" uuid;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "box_width_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "box_depth_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "box_height_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "box_weight_grams" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "box_dimension_media_id" uuid;--> statement-breakpoint
ALTER TABLE "product_care_instructions" ADD CONSTRAINT "product_care_instructions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_care_instructions" ADD CONSTRAINT "product_care_instructions_care_instruction_id_care_instructions_id_fk" FOREIGN KEY ("care_instruction_id") REFERENCES "public"."care_instructions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_care_instructions_unique" ON "product_care_instructions" USING btree ("product_id","care_instruction_id") WHERE "product_care_instructions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "product_care_instructions_product_id_idx" ON "product_care_instructions" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "product_media_unique" ON "product_media" USING btree ("product_id","media_id") WHERE "product_media"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "product_media_product_id_idx" ON "product_media" USING btree ("product_id");--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_product_dimension_media_id_media_id_fk" FOREIGN KEY ("product_dimension_media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_box_dimension_media_id_media_id_fk" FOREIGN KEY ("box_dimension_media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- compare_at_price kini dihitung dari discount_percent; turunkan persen dari data lama supaya harga coret tetap tampil.
UPDATE "product_variants" SET "discount_percent" = LEAST(99, GREATEST(1, ROUND(100 - "price" * 100.0 / "compare_at_price")))
WHERE "compare_at_price" IS NOT NULL AND "compare_at_price" > "price";
