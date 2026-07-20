import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";

/** Fábrica para los catálogos homogéneos (id/tenant/nombre). */
function catalogoSimple(tabla: string) {
  return pgTable(
    tabla,
    {
      id: uuid("id").primaryKey().defaultRandom(),
      tenantId: text("tenant_id").notNull(),
      nombre: text("nombre").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index(`idx_${tabla}_tenant`).on(t.tenantId)],
  );
}

export const tipoVehiculo = catalogoSimple("tipo_vehiculo");
export const marca = catalogoSimple("marca");
export const color = catalogoSimple("color");
export const grua = catalogoSimple("grua");
export const entidadOrigen = catalogoSimple("entidad_origen");
export const juzgadoFiscalia = catalogoSimple("juzgado_fiscalia");
export const motivoRetencion = catalogoSimple("motivo_retencion");

// `modelo` cuelga de `marca` (mismo tenant; RLS + app-layer garantizan el aislamiento).
export const modelo = pgTable(
  "modelo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    marcaId: uuid("marca_id").notNull(),
    nombre: text("nombre").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_modelo_tenant").on(t.tenantId), index("idx_modelo_marca").on(t.marcaId)],
);
