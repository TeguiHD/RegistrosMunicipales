import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";

export const remate = pgTable(
  "remate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nombre: text("nombre").notNull(),
    decreto: text("decreto"),
    fecha: timestamp("fecha", { withTimezone: true }),
    tribunal: text("tribunal"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_remate_tenant").on(t.tenantId)],
);

export const remateItem = pgTable(
  "remate_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    remateId: uuid("remate_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    nOrden: integer("n_orden"),
    propietarioId: uuid("propietario_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_remate_item_remate").on(t.tenantId, t.remateId), index("idx_remate_item_custodia").on(t.tenantId, t.custodiaId)],
);
