CREATE TABLE "custodia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"n_ingreso" integer NOT NULL,
	"fecha_ingreso" timestamp with time zone NOT NULL,
	"patente_cifrada" text,
	"patente_bidx" text,
	"tipo_id" uuid,
	"marca_id" uuid,
	"modelo_id" uuid,
	"color_id" uuid,
	"anio" integer,
	"con_llave" boolean,
	"n_motor_cifrado" text,
	"n_chasis_cifrado" text,
	"entidad_origen_id" uuid,
	"grua_id" uuid,
	"traslado_por" text,
	"juzgado_fiscalia_id" uuid,
	"acta_numero" text,
	"parte_citacion" text,
	"motivo_id" uuid,
	"ubicacion_patio" text,
	"estado_actual" text DEFAULT 'ingresado' NOT NULL,
	"observaciones_cifradas" text,
	"fecha_entrega" timestamp with time zone,
	"alerta_id" uuid,
	"version" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custodia_estado_historial" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"custodia_id" uuid NOT NULL,
	"estado" text NOT NULL,
	"motivo" text,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_custodia_tenant_ningreso" ON "custodia" ("tenant_id","n_ingreso");--> statement-breakpoint
CREATE INDEX "idx_custodia_patente_bidx" ON "custodia" ("tenant_id","patente_bidx");--> statement-breakpoint
CREATE INDEX "idx_custodia_estado" ON "custodia" ("tenant_id","estado_actual","fecha_ingreso");--> statement-breakpoint
CREATE INDEX "idx_historial_custodia" ON "custodia_estado_historial" ("tenant_id","custodia_id");