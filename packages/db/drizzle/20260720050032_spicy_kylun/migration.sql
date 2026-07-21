CREATE TABLE "auditoria_cadena_cabeza" (
	"tenant_id" text PRIMARY KEY,
	"head_hash" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bitacora_auditoria" ADD COLUMN "hash_version" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "member_organization_user_uidx" ON "member" ("organization_id","user_id");