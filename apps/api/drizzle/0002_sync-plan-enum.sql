ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "read_by_staff" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "read_by_visitor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TYPE "public"."plan" ADD VALUE IF NOT EXISTS 'basic';--> statement-breakpoint
ALTER TYPE "public"."plan" ADD VALUE IF NOT EXISTS 'standard';--> statement-breakpoint
ALTER TYPE "public"."plan" ADD VALUE IF NOT EXISTS 'edition';--> statement-breakpoint
ALTER TYPE "public"."plan" ADD VALUE IF NOT EXISTS 'premium';