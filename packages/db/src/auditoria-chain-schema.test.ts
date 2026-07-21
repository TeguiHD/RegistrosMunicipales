import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";

const ownerUrl = requiredTestDatabaseUrl("DATABASE_URL");
const ownerSql = postgres(ownerUrl, { max: 2 });

afterAll(async () => {
  await ownerSql.end();
});

describe("schema de la cadena de auditoría", () => {
  it("persiste versión, head e invariantes/indexes en la BD", async () => {
    const columnas = await ownerSql`
      SELECT column_name, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'bitacora_auditoria'
        AND column_name IN ('actor_id', 'hash_version')
      ORDER BY column_name
    `;
    expect(columnas).toEqual([
      expect.objectContaining({
        column_name: "actor_id",
        is_nullable: "YES",
      }),
      expect.objectContaining({
        column_name: "hash_version",
        is_nullable: "NO",
        column_default: null,
      }),
    ]);

    const objetos = await ownerSql`
      SELECT relname
      FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relname IN (
          'auditoria_cadena_cabeza',
          'auditoria_tenant_hash_unico',
          'auditoria_tenant_prev_hash_unico',
          'auditoria_tenant_genesis_unica'
        )
      ORDER BY relname
    `;
    expect(objetos.map(({ relname }) => relname)).toEqual([
      "auditoria_cadena_cabeza",
      "auditoria_tenant_genesis_unica",
      "auditoria_tenant_hash_unico",
      "auditoria_tenant_prev_hash_unico",
    ]);

    const constraints = await ownerSql`
      SELECT conname, pg_get_constraintdef(oid, true) AS definition
      FROM pg_constraint
      WHERE conrelid IN (
        'public.bitacora_auditoria'::regclass,
        'public.auditoria_cadena_cabeza'::regclass
      )
        AND conname IN (
          'auditoria_tenant_hash_unico',
          'auditoria_prev_hash_fk',
          'auditoria_campos_validos',
          'auditoria_head_tenant_no_vacio',
          'auditoria_head_hash_valido',
          'auditoria_head_fk'
        )
      ORDER BY conname
    `;
    expect(constraints).toHaveLength(6);
    expect(
      constraints.find(
        ({ conname }) => conname === "auditoria_tenant_hash_unico",
      )?.definition,
    ).toBe("UNIQUE (tenant_id, hash)");
    expect(
      constraints.find(({ conname }) => conname === "auditoria_prev_hash_fk")
        ?.definition,
    ).toContain(
      "FOREIGN KEY (tenant_id, prev_hash) REFERENCES bitacora_auditoria(tenant_id, hash)",
    );

    const auditCheck = constraints.find(
      ({ conname }) => conname === "auditoria_campos_validos",
    )?.definition;
    expect(auditCheck).toContain(
      "tenant_id = auditoria_trim_ecmascript(tenant_id)",
    );
    expect(auditCheck).toContain(
      "actor_id = auditoria_trim_ecmascript(actor_id)",
    );
    expect(auditCheck).toContain("hash_version = 1");
    expect(auditCheck).toContain("hash_version = 2");
    expect(auditCheck).toContain("accion = auditoria_trim_ecmascript(accion)");
    expect(auditCheck).toContain(
      "recurso = auditoria_trim_ecmascript(recurso)",
    );
    expect(auditCheck).toMatch(/hash_version = ANY \(ARRAY\[1, 2\]\)/);

    const headTenantCheck = constraints.find(
      ({ conname }) => conname === "auditoria_head_tenant_no_vacio",
    )?.definition;
    expect(headTenantCheck).toContain(
      "tenant_id = auditoria_trim_ecmascript(tenant_id)",
    );

    const indices = await ownerSql`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'auditoria_tenant_prev_hash_unico',
          'auditoria_tenant_genesis_unica'
        )
      ORDER BY indexname
    `;
    expect(indices).toHaveLength(2);
    expect(
      indices.find(
        ({ indexname }) => indexname === "auditoria_tenant_prev_hash_unico",
      )?.indexdef,
    ).toContain(
      "UNIQUE INDEX auditoria_tenant_prev_hash_unico ON public.bitacora_auditoria",
    );
    expect(
      indices.find(
        ({ indexname }) => indexname === "auditoria_tenant_prev_hash_unico",
      )?.indexdef,
    ).toContain("WHERE (prev_hash IS NOT NULL)");
    expect(
      indices.find(
        ({ indexname }) => indexname === "auditoria_tenant_genesis_unica",
      )?.indexdef,
    ).toContain(
      "UNIQUE INDEX auditoria_tenant_genesis_unica ON public.bitacora_auditoria",
    );
    expect(
      indices.find(
        ({ indexname }) => indexname === "auditoria_tenant_genesis_unica",
      )?.indexdef,
    ).toContain("WHERE (prev_hash IS NULL)");

    const seguridadRls = await ownerSql`
      SELECT relname, relrowsecurity, relforcerowsecurity
      FROM pg_class
      WHERE oid IN (
        'public.bitacora_auditoria'::regclass,
        'public.auditoria_cadena_cabeza'::regclass
      )
      ORDER BY relname
    `;
    expect(seguridadRls).toEqual([
      {
        relname: "auditoria_cadena_cabeza",
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
      {
        relname: "bitacora_auditoria",
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
    ]);
  });
});
