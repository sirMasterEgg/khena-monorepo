ALTER TABLE "orders" ALTER COLUMN "buyer_email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "buyer_phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "shipping_address" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "shipping_city" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "shipping_province" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "shipping_postal_code" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "payment_provider" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "tracking_token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "is_packed" boolean;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "unit_cost" bigint;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_method" varchar(30);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "cashier_name" varchar(255);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "marketplace_name" varchar(50);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_date" date;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_time_slot" varchar(30);--> statement-breakpoint
CREATE INDEX "orders_channel_order_date_idx" ON "orders" USING btree ("channel","order_date");--> statement-breakpoint
CREATE INDEX "orders_delivery_date_idx" ON "orders" USING btree ("delivery_date") WHERE "orders"."delivery_date" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_marketplace_invoice_unique" ON "orders" USING btree ("marketplace_name","invoice_number") WHERE "orders"."channel" = 'marketplace' and "orders"."deleted_at" is null;