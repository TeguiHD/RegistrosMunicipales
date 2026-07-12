CREATE TABLE "bitacora_auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" text NOT NULL,
	"actor_id" text,
	"accion" text NOT NULL,
	"recurso" text NOT NULL,
	"datos" jsonb,
	"prev_hash" text,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
