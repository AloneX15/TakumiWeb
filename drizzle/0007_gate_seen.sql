ALTER TABLE "private_instances" ADD COLUMN "gate_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "private_instances" ADD COLUMN "gate_seen_version" varchar(40);