CREATE TABLE "skin_textures" (
	"sha256" varchar(64) PRIMARY KEY NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "skin_textures_uploaded_idx" ON "skin_textures" USING btree ("uploaded_at");--> statement-breakpoint
-- Images worn before this table existed. Blobs of skins already replaced are not known and stay in the store.
INSERT INTO "skin_textures" ("sha256")
SELECT "skin_sha" FROM "user_skins" WHERE "skin_sha" IS NOT NULL
UNION
SELECT "cape_sha" FROM "user_skins" WHERE "cape_sha" IS NOT NULL
ON CONFLICT DO NOTHING;
