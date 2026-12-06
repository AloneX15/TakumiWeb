ALTER TABLE "private_instances" ADD COLUMN "image_sha" varchar(64);--> statement-breakpoint
ALTER TABLE "private_instances" ADD COLUMN "image_type" varchar(16);