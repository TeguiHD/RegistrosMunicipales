import { pgTable, uuid, text, integer, boolean, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

export const custodia = pgTable(
  "custodia",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nIngreso: integer("n_ingreso").notNull(),
    fechaIngreso: timestamp("fecha_ingreso", { withTimezone: true }).notNull(),
    // PII cifrada (payload de encryptField) + blind index (HMAC) para búsqueda exacta.
    patenteCifrada: text("patente_cifrada"),
    patenteBidx: text("patente_bidx"),
    tipoId: uuid("tipo_id"),
    marcaId: uuid("marca_id"),
    modeloId: uuid("modelo_id"),
    colorId: uuid("color_id"),
    anio: integer("anio"),
    conLlave: boolean("con_llave"),
    nMotorCifrado: text("n_motor_cifrado"),
    nChasisCifrado: text("n_chasis_cifrado"),
    entidadOrigenId: uuid("entidad_origen_id"),
    gruaId: uuid("grua_id"),
    trasladoPor: text("traslado_por"),
    juzgadoFiscaliaId: uuid("juzgado_fiscalia_id"),
    actaNumero: text("acta_numero"),
    parteCitacion: text("parte_citacion"),
    motivoId: uuid("motivo_id"),
    ubicacionPatio: text("ubicacion_patio"),
    estadoActual: text("estado_actual").notNull().default("ingresado"),
    observacionesCifradas: text("observaciones_cifradas"),
    fechaEntrega: timestamp("fecha_entrega", { withTimezone: true }),
    alertaId: uuid("alerta_id"),
    version: integer("version").notNull().default(0),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uq_custodia_tenant_ningreso").on(t.tenantId, t.nIngreso),
    index("idx_custodia_patente_bidx").on(t.tenantId, t.patenteBidx),
    index("idx_custodia_estado").on(t.tenantId, t.estadoActual, t.fechaIngreso),
  ],
);

export const custodiaEstadoHistorial = pgTable(
  "custodia_estado_historial",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    estado: text("estado").notNull(),
    motivo: text("motivo"),
    actorId: text("actor_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_historial_custodia").on(t.tenantId, t.custodiaId)],
);
