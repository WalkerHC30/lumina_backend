CREATE TYPE "public"."booking_source" AS ENUM('app', 'walk_in', 'phone', 'admin');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('scheduled', 'checked_in', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'paid', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."store_user_role" AS ENUM('owner', 'designer');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'staff', 'customer');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'inactive', 'suspended', 'deleted');--> statement-breakpoint
CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"booking_no" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"stylist_id" uuid NOT NULL,
	"created_by_user_id" uuid,
	"updated_by_user_id" uuid,
	"service_name" text NOT NULL,
	"service_code" text,
	"service_duration_min" bigint NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "booking_status" DEFAULT 'scheduled' NOT NULL,
	"payment_status" "payment_status" DEFAULT 'unpaid' NOT NULL,
	"source" "booking_source" DEFAULT 'app' NOT NULL,
	"currency" text DEFAULT 'TWD' NOT NULL,
	"total_amount" numeric(10, 2),
	"deposit_amount" numeric(10, 2),
	"is_reminder_enabled" boolean DEFAULT false NOT NULL,
	"reminder_sent_at" timestamp with time zone,
	"customer_note" text,
	"internal_note" text,
	"checked_in_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "booking_time_range_chk" CHECK ("booking"."ends_at" > "booking"."starts_at"),
	CONSTRAINT "booking_total_amount_non_negative_chk" CHECK ("booking"."total_amount" is null or "booking"."total_amount" >= 0),
	CONSTRAINT "booking_deposit_amount_non_negative_chk" CHECK ("booking"."deposit_amount" is null or "booking"."deposit_amount" >= 0),
	CONSTRAINT "booking_duration_positive_chk" CHECK ("booking"."service_duration_min" > 0)
);
--> statement-breakpoint
CREATE TABLE "store" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"phone" text,
	"city" text,
	"address" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_user_membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"stylist_id" uuid,
	"role" "store_user_role" NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_user_membership_designer_requires_stylist_chk" CHECK ("store_user_membership"."role" <> 'designer' or "store_user_membership"."stylist_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "stylist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"avatar_url" text,
	"email" text,
	"phone" text NOT NULL,
	"city" text,
	"status" text DEFAULT 'active',
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"line_id" text,
	"account" text,
	"name" text NOT NULL,
	"display_name" text,
	"role" "user_role" DEFAULT 'customer' NOT NULL,
	"email" text,
	"phone" text,
	"password_hash" text,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"avatar_url" text,
	"last_login_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" bigint DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_store_id_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."store"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_customer_id_app_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_stylist_id_stylist_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylist"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_created_by_user_id_app_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_updated_by_user_id_app_user_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "store_user_membership" ADD CONSTRAINT "store_user_membership_store_id_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."store"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "store_user_membership" ADD CONSTRAINT "store_user_membership_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "store_user_membership" ADD CONSTRAINT "store_user_membership_stylist_id_stylist_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylist"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "stylist" ADD CONSTRAINT "stylist_store_id_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."store"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "booking_store_booking_no_uidx" ON "booking" USING btree ("store_id","booking_no");--> statement-breakpoint
CREATE INDEX "booking_store_time_idx" ON "booking" USING btree ("store_id","starts_at");--> statement-breakpoint
CREATE INDEX "booking_store_stylist_time_idx" ON "booking" USING btree ("store_id","stylist_id","starts_at");--> statement-breakpoint
CREATE INDEX "booking_store_customer_time_idx" ON "booking" USING btree ("store_id","customer_id","starts_at");--> statement-breakpoint
CREATE INDEX "booking_store_status_time_idx" ON "booking" USING btree ("store_id","status","starts_at");--> statement-breakpoint
CREATE INDEX "booking_start_end_idx" ON "booking" USING btree ("starts_at","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "store_slug_uidx" ON "store" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "store_is_active_idx" ON "store" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "store_user_membership_store_user_uidx" ON "store_user_membership" USING btree ("store_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "store_user_membership_store_stylist_uidx" ON "store_user_membership" USING btree ("store_id","stylist_id") WHERE "store_user_membership"."stylist_id" is not null;--> statement-breakpoint
CREATE INDEX "store_user_membership_user_store_idx" ON "store_user_membership" USING btree ("user_id","store_id");--> statement-breakpoint
CREATE INDEX "store_user_membership_store_role_idx" ON "store_user_membership" USING btree ("store_id","role","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "stylist_store_slug_uidx" ON "stylist" USING btree ("store_id","slug");--> statement-breakpoint
CREATE INDEX "stylist_store_active_idx" ON "stylist" USING btree ("store_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_line_id_active_uidx" ON "app_user" USING btree ("line_id") WHERE "app_user"."deleted_at" is null and "app_user"."line_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_account_active_uidx" ON "app_user" USING btree ("account") WHERE "app_user"."deleted_at" is null and "app_user"."account" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_email_active_uidx" ON "app_user" USING btree ("email") WHERE "app_user"."deleted_at" is null and "app_user"."email" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_phone_active_uidx" ON "app_user" USING btree ("phone") WHERE "app_user"."deleted_at" is null and "app_user"."phone" is not null;--> statement-breakpoint
CREATE INDEX "app_user_role_status_idx" ON "app_user" USING btree ("role","status");--> statement-breakpoint
CREATE INDEX "app_user_last_login_idx" ON "app_user" USING btree ("last_login_at");--> statement-breakpoint
CREATE INDEX "app_user_deleted_at_idx" ON "app_user" USING btree ("deleted_at");