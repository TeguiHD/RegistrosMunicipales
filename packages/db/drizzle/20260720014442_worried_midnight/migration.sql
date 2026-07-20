CREATE TABLE "adjunto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"custodia_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"storage_ref" text NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entrega" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"custodia_id" uuid NOT NULL,
	"fecha" timestamp with time zone NOT NULL,
	"receptor_nombre_cifrado" text,
	"receptor_rut_cifrado" text,
	"receptor_rut_bidx" text,
	"acta_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pago_arancel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"custodia_id" uuid NOT NULL,
	"numero_comprobante" text NOT NULL,
	"fecha_pago" timestamp with time zone NOT NULL,
	"monto" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "propietario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"custodia_id" uuid NOT NULL,
	"nombre_cifrado" text NOT NULL,
	"rut_cifrado" text NOT NULL,
	"rut_bidx" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_adjunto_custodia" ON "adjunto" ("tenant_id","custodia_id");--> statement-breakpoint
CREATE INDEX "idx_entrega_custodia" ON "entrega" ("tenant_id","custodia_id");--> statement-breakpoint
CREATE INDEX "idx_pago_custodia" ON "pago_arancel" ("tenant_id","custodia_id");--> statement-breakpoint
CREATE INDEX "idx_propietario_tenant" ON "propietario" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_propietario_rut_bidx" ON "propietario" ("tenant_id","rut_bidx");