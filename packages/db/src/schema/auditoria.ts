import {
  pgTable,
  uuid,
  text,
  jsonb,
  timestamp,
  smallint,
} from "drizzle-orm/pg-core";

export const bitacoraAuditoria = pgTable("bitacora_auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: text("tenant_id").notNull(),
  // La historia v1 admitía actor null. 9008 lo conserva sólo para v1 y exige
  // actor canónico en toda escritura v2; el servicio nuevo siempre lo requiere.
  actorId: text("actor_id"),
  accion: text("accion").notNull(),
  recurso: text("recurso").notNull(),
  datos: jsonb("datos"),
  prevHash: text("prev_hash"),
  hash: text("hash").notNull(),
  // La migración expand rellena filas históricas como v1; la siguiente quita
  // el default para que todo escritor nuevo declare su versión explícitamente.
  hashVersion: smallint("hash_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const auditoriaCadenaCabeza = pgTable("auditoria_cadena_cabeza", {
  tenantId: text("tenant_id").primaryKey(),
  headHash: text("head_hash").notNull(),
});
