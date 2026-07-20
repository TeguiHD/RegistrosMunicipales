import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";

export const propietario = pgTable(
  "propietario",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    nombreCifrado: text("nombre_cifrado").notNull(),
    rutCifrado: text("rut_cifrado").notNull(),
    rutBidx: text("rut_bidx").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_propietario_tenant").on(t.tenantId), index("idx_propietario_rut_bidx").on(t.tenantId, t.rutBidx)],
);

export const pagoArancel = pgTable(
  "pago_arancel",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    numeroComprobante: text("numero_comprobante").notNull(),
    fechaPago: timestamp("fecha_pago", { withTimezone: true }).notNull(),
    monto: integer("monto"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_pago_custodia").on(t.tenantId, t.custodiaId)],
);

export const entrega = pgTable(
  "entrega",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull(),
    receptorNombreCifrado: text("receptor_nombre_cifrado"),
    receptorRutCifrado: text("receptor_rut_cifrado"),
    receptorRutBidx: text("receptor_rut_bidx"),
    actaRef: text("acta_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_entrega_custodia").on(t.tenantId, t.custodiaId)],
);

export const adjunto = pgTable(
  "adjunto",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    tipo: text("tipo").notNull(),
    storageRef: text("storage_ref").notNull(),
    hash: text("hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_adjunto_custodia").on(t.tenantId, t.custodiaId)],
);
