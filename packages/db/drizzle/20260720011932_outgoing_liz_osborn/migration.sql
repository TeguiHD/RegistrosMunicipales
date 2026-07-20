CREATE TABLE "color" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entidad_origen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grua" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "juzgado_fiscalia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marca" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modelo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"marca_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "motivo_retencion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tipo_vehiculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"nombre" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_color_tenant" ON "color" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_entidad_origen_tenant" ON "entidad_origen" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_grua_tenant" ON "grua" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_juzgado_fiscalia_tenant" ON "juzgado_fiscalia" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_marca_tenant" ON "marca" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_modelo_tenant" ON "modelo" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_modelo_marca" ON "modelo" ("marca_id");--> statement-breakpoint
CREATE INDEX "idx_motivo_retencion_tenant" ON "motivo_retencion" ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_tipo_vehiculo_tenant" ON "tipo_vehiculo" ("tenant_id");