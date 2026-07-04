import type { Sql } from "postgres";

export async function withTenant<T>(sql: Sql, tenantId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  const tenantIdLimpio = tenantId.trim();
  if (!tenantIdLimpio) {
    // Defensa app-layer contra middleware que falle abierto con ''/blank; complementa el CHECK de BD `departamento_tenant_no_vacio`.
    throw new Error("withTenant: tenantId vacío — el contexto de tenant debe venir de una sesión verificada");
  }

  return sql.begin(async (tx) => {
    // set_config(..., true) = SET LOCAL: vive solo en esta transacción.
    await tx`SELECT set_config('app.tenant_id', ${tenantIdLimpio}, true)`;
    return fn(tx as unknown as Sql);
  }) as Promise<T>;
}
