CREATE TYPE "public"."release_platform" AS ENUM('windows', 'macos', 'linux');--> statement-breakpoint
CREATE TABLE "release_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_id" uuid NOT NULL,
	"platform" "release_platform" NOT NULL,
	"kind" varchar(20) NOT NULL,
	"file_name" text NOT NULL,
	"download_url" text NOT NULL,
	"file_size" bigint,
	"sha256" varchar(64),
	"downloads" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "release_assets" ADD CONSTRAINT "release_assets_release_id_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "release_assets_kind_idx" ON "release_assets" USING btree ("release_id","kind");