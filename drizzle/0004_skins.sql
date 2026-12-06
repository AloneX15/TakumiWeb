CREATE TYPE "public"."skin_model" AS ENUM('classic', 'slim');--> statement-breakpoint
CREATE TABLE "minecraft_accounts" (
	"uuid" varchar(32) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(16) NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_skins" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"skin_sha" varchar(64),
	"model" "skin_model" DEFAULT 'classic' NOT NULL,
	"cape_sha" varchar(64),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "minecraft_accounts" ADD CONSTRAINT "minecraft_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_skins" ADD CONSTRAINT "user_skins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "minecraft_accounts_user_idx" ON "minecraft_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_skins_skin_idx" ON "user_skins" USING btree ("skin_sha");--> statement-breakpoint
CREATE INDEX "user_skins_cape_idx" ON "user_skins" USING btree ("cape_sha");