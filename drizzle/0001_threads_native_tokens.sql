ALTER TABLE "social_connections" ADD COLUMN "access_token_cipher" text;--> statement-breakpoint
ALTER TABLE "social_connections" ADD COLUMN "token_expires_at" timestamp with time zone;