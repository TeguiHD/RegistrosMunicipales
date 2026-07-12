import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";

export const bitacoraAuditoria = pgTable("bitacora_auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: text("tenant_id").notNull(),
  actorId: text("actor_id"),
  accion: text("accion").notNull(),
  recurso: text("recurso").notNull(),
  datos: jsonb("datos"),
  prevHash: text("prev_hash"),
  hash: text("hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
