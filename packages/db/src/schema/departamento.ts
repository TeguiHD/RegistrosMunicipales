import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";

export const departamento = pgTable(
  "departamento",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nombre: text("nombre").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_departamento_tenant").on(t.tenantId)],
);
