CREATE TABLE "remate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"decreto" text,
	"fecha" timestamp with time zone,
	"tribunal" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "remate_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"remate_id" uuid NOT NULL,
	"custodia_id" uuid NOT NULL,
	"n_orden" integer,
	"propietario_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_remate_tenant" ON "remate" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_remate_item_remate" ON "remate_item" ("tenant_id","remate_id");--> statement-breakpoint
CREATE INDEX "idx_remate_item_custodia" ON "remate_item" ("tenant_id","custodia_id");